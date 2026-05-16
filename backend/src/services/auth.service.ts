import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createLogger } from "winston";
import { DatabaseService } from "./database.service";

interface User {
  id: number;
  email: string;
  password: string;
  name: string;
  role: "admin" | "rh" | "encadreur" | "student";
  isActive: boolean;
  isApproved: boolean;
  approvedBy?: number;
  approvedAt?: Date;
  lastLogin?: Date;
  createdAt: Date;
  updatedAt: Date;
}

interface LoginCredentials {
  email: string;
  password: string;
}

interface RegisterData {
  email: string;
  password: string;
  name: string;
  role: "rh" | "encadreur" | "student";
}

interface JWTPayload {
  userId: number;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export class AuthService {
  private dbService: DatabaseService;
  private logger: createLogger.Logger;
  private jwtSecret: string;
  private jwtRefreshSecret: string;
  private jwtExpiry: string;
  private jwtRefreshExpiry: string;
  private maxLoginAttempts: number;
  private lockoutTime: number;
  private loginAttempts: Map<string, { count: number; lockUntil?: Date }> =
    new Map();

  constructor(dbService: DatabaseService) {
    this.dbService = dbService;
    this.logger = createLogger({
      level: "info",
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString(),
      },
    });

    this.jwtSecret = process.env.JWT_SECRET || "your-secret-key";
    this.jwtRefreshSecret =
      process.env.JWT_REFRESH_SECRET || "your-refresh-secret-key";
    this.jwtExpiry = process.env.JWT_EXPIRY || "15m";
    this.jwtRefreshExpiry = process.env.JWT_REFRESH_EXPIRY || "7d";
    this.maxLoginAttempts = 5;
    this.lockoutTime = 15 * 60 * 1000; // 15 minutes
  }

  private async hashPassword(password: string): Promise<string> {
    const saltRounds = 12;
    return bcrypt.hash(password, saltRounds);
  }

  private async comparePassword(
    password: string,
    hash: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  private generateTokens(user: User): AuthTokens {
    const payload: JWTPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + this.parseExpiry(this.jwtExpiry),
    };

    const accessToken = jwt.sign(payload, this.jwtSecret, {
      expiresIn: this.jwtExpiry,
    });
    const refreshToken = jwt.sign(
      { userId: user.id, type: "refresh" },
      this.jwtRefreshSecret,
      { expiresIn: this.jwtRefreshExpiry },
    );

    return {
      accessToken,
      refreshToken,
      expiresIn: this.parseExpiry(this.jwtExpiry),
    };
  }

  private parseExpiry(expiry: string): number {
    const unit = expiry.slice(-1);
    const value = parseInt(expiry.slice(0, -1));

    switch (unit) {
      case "s":
        return value;
      case "m":
        return value * 60;
      case "h":
        return value * 3600;
      case "d":
        return value * 86400;
      default:
        return 900; // Default 15 minutes
    }
  }

  private verifyToken(token: string, secret: string): any {
    try {
      return jwt.verify(token, secret);
    } catch (error) {
      throw new Error("Invalid token");
    }
  }

  private isAccountLocked(email: string): boolean {
    const attempts = this.loginAttempts.get(email);
    if (!attempts) return false;

    if (attempts.lockUntil && attempts.lockUntil > new Date()) {
      return true;
    }

    return false;
  }

  private recordLoginAttempt(email: string, success: boolean): void {
    const attempts = this.loginAttempts.get(email) || { count: 0 };

    if (success) {
      this.loginAttempts.delete(email);
    } else {
      attempts.count++;

      if (attempts.count >= this.maxLoginAttempts) {
        attempts.lockUntil = new Date(Date.now() + this.lockoutTime);
      }

      this.loginAttempts.set(email, attempts);
    }
  }

  private getRemainingLockoutTime(email: string): number {
    const attempts = this.loginAttempts.get(email);
    if (!attempts || !attempts.lockUntil) return 0;

    const remaining = attempts.lockUntil.getTime() - Date.now();
    return Math.max(0, Math.floor(remaining / 1000));
  }

  async register(
    data: RegisterData,
  ): Promise<{ user: Omit<User, "password">; tokens: AuthTokens }> {
    try {
      // Check if user already exists
      const existingUser = await this.dbService.queryOne<User>(
        "SELECT id FROM users WHERE email = ?",
        [data.email],
      );

      if (existingUser) {
        throw new Error("User with this email already exists");
      }

      // Hash password
      const hashedPassword = await this.hashPassword(data.password);

      // Determine if user needs approval (students get auto-approved, others need admin approval)
      const needsApproval = data.role !== "student";

      // Create user
      const result = await this.dbService.execute(
        "INSERT INTO users (email, password, name, role, isActive, isApproved, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
          data.email,
          hashedPassword,
          data.name,
          data.role,
          true,
          !needsApproval,
          new Date(),
          new Date(),
        ],
      );

      // Get created user
      const user = await this.dbService.queryOne<User>(
        "SELECT id, email, name, role, isActive, createdAt, updatedAt FROM users WHERE id = ?",
        [result.insertId],
      );

      if (!user) {
        throw new Error("Failed to create user");
      }

      // Generate tokens
      const tokens = this.generateTokens(user);

      // Update last login
      await this.dbService.execute(
        "UPDATE users SET lastLogin = ? WHERE id = ?",
        [new Date(), user.id],
      );

      this.logger.info("User registered successfully", {
        userId: user.id,
        email: user.email,
      });

      const { password: _, ...userWithoutPassword } = user;
      return { user: userWithoutPassword, tokens };
    } catch (error) {
      this.logger.error("Registration failed:", error);
      throw error;
    }
  }

  async login(
    credentials: LoginCredentials,
  ): Promise<{ user: Omit<User, "password">; tokens: AuthTokens }> {
    try {
      // Check if account is locked
      if (this.isAccountLocked(credentials.email)) {
        const remainingTime = this.getRemainingLockoutTime(credentials.email);
        throw new Error(
          `Account locked. Try again in ${remainingTime} seconds`,
        );
      }

      // Get user
      const user = await this.dbService.queryOne<User>(
        "SELECT * FROM users WHERE email = ? AND isActive = ?",
        [credentials.email, true],
      );

      if (!user) {
        this.recordLoginAttempt(credentials.email, false);
        throw new Error("Invalid credentials");
      }

      // Check if user is approved
      if (!user.isApproved) {
        this.recordLoginAttempt(credentials.email, false);
        throw new Error(
          "Your account is pending admin approval. Please wait for an administrator to approve your account.",
        );
      }

      // Check password
      const isPasswordValid = await this.comparePassword(
        credentials.password,
        user.password,
      );
      if (!isPasswordValid) {
        this.recordLoginAttempt(credentials.email, false);
        throw new Error("Invalid credentials");
      }

      // Generate tokens
      const tokens = this.generateTokens(user);

      // Update last login
      await this.dbService.execute(
        "UPDATE users SET lastLogin = ? WHERE id = ?",
        [new Date(), user.id],
      );

      // Record successful login
      this.recordLoginAttempt(credentials.email, true);

      this.logger.info("User logged in successfully", {
        userId: user.id,
        email: user.email,
      });

      const { password: _, ...userWithoutPassword } = user;
      return { user: userWithoutPassword, tokens };
    } catch (error) {
      this.logger.error("Login failed:", error);
      throw error;
    }
  }

  async refreshToken(refreshToken: string): Promise<AuthTokens> {
    try {
      // Verify refresh token
      const decoded = this.verifyToken(refreshToken, this.jwtRefreshSecret);

      if (decoded.type !== "refresh") {
        throw new Error("Invalid refresh token");
      }

      // Get user
      const user = await this.dbService.queryOne<User>(
        "SELECT * FROM users WHERE id = ? AND isActive = ?",
        [decoded.userId, true],
      );

      if (!user) {
        throw new Error("User not found");
      }

      // Generate new tokens
      const tokens = this.generateTokens(user);

      this.logger.info("Token refreshed successfully", { userId: user.id });

      return tokens;
    } catch (error) {
      this.logger.error("Token refresh failed:", error);
      throw error;
    }
  }

  async changePassword(
    userId: number,
    oldPassword: string,
    newPassword: string,
  ): Promise<void> {
    try {
      // Get user
      const user = await this.dbService.queryOne<User>(
        "SELECT * FROM users WHERE id = ? AND isActive = ?",
        [userId, true],
      );

      if (!user) {
        throw new Error("User not found");
      }

      // Verify old password
      const isOldPasswordValid = await this.comparePassword(
        oldPassword,
        user.password,
      );
      if (!isOldPasswordValid) {
        throw new Error("Invalid old password");
      }

      // Hash new password
      const hashedNewPassword = await this.hashPassword(newPassword);

      // Update password
      await this.dbService.execute(
        "UPDATE users SET password = ?, updatedAt = ? WHERE id = ?",
        [hashedNewPassword, new Date(), userId],
      );

      this.logger.info("Password changed successfully", { userId });
    } catch (error) {
      this.logger.error("Password change failed:", error);
      throw error;
    }
  }

  async updateProfile(
    userId: number,
    updates: Partial<Pick<User, "name" | "email">>,
  ): Promise<Omit<User, "password">> {
    try {
      // Check if email is being updated and if it's already taken
      if (updates.email) {
        const existingUser = await this.dbService.queryOne<User>(
          "SELECT id FROM users WHERE email = ? AND id != ?",
          [updates.email, userId],
        );

        if (existingUser) {
          throw new Error("Email already in use");
        }
      }

      // Build update query
      const updateFields = [];
      const updateValues = [];

      if (updates.name) {
        updateFields.push("name = ?");
        updateValues.push(updates.name);
      }

      if (updates.email) {
        updateFields.push("email = ?");
        updateValues.push(updates.email);
      }

      if (updateFields.length === 0) {
        throw new Error("No valid fields to update");
      }

      updateFields.push("updatedAt = ?");
      updateValues.push(new Date());
      updateValues.push(userId);

      // Update user
      await this.dbService.execute(
        `UPDATE users SET ${updateFields.join(", ")} WHERE id = ?`,
        updateValues,
      );

      // Get updated user
      const user = await this.dbService.queryOne<User>(
        "SELECT id, email, name, role, isActive, lastLogin, createdAt, updatedAt FROM users WHERE id = ?",
        [userId],
      );

      if (!user) {
        throw new Error("Failed to update user");
      }

      const { password: _, ...userWithoutPassword } = user;
      return userWithoutPassword;
    } catch (error) {
      this.logger.error("Profile update failed:", error);
      throw error;
    }
  }

  async deactivateUser(userId: number): Promise<void> {
    try {
      await this.dbService.execute(
        "UPDATE users SET isActive = ?, updatedAt = ? WHERE id = ?",
        [false, new Date(), userId],
      );

      this.logger.info("User deactivated", { userId });
    } catch (error) {
      this.logger.error("User deactivation failed:", error);
      throw error;
    }
  }

  async getUserById(userId: number): Promise<Omit<User, "password"> | null> {
    try {
      const user = await this.dbService.queryOne<User>(
        "SELECT id, email, name, role, isActive, lastLogin, createdAt, updatedAt FROM users WHERE id = ?",
        [userId],
      );

      if (!user) {
        return null;
      }

      const { password: _, ...userWithoutPassword } = user;
      return userWithoutPassword;
    } catch (error) {
      this.logger.error("Get user by ID failed:", error);
      throw error;
    }
  }

  async getAllUsers(
    page: number = 1,
    limit: number = 10,
  ): Promise<{
    users: Omit<User, "password">[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    try {
      const offset = (page - 1) * limit;

      // Get users
      const users = await this.dbService.query<User>(
        "SELECT id, email, name, role, isActive, lastLogin, createdAt, updatedAt FROM users ORDER BY createdAt DESC LIMIT ? OFFSET ?",
        [limit, offset],
      );

      // Get total count
      const totalResult = await this.dbService.queryOne<{ total: number }>(
        "SELECT COUNT(*) as total FROM users",
      );

      const total = totalResult?.total || 0;
      const totalPages = Math.ceil(total / limit);

      const usersWithoutPassword = users.map((user) => {
        const { password: _, ...userWithoutPassword } = user;
        return userWithoutPassword;
      });

      return {
        users: usersWithoutPassword,
        total,
        page,
        totalPages,
      };
    } catch (error) {
      this.logger.error("Get all users failed:", error);
      throw error;
    }
  }

  async verifyAccessToken(
    token: string,
  ): Promise<Omit<User, "password"> | null> {
    try {
      const decoded = this.verifyToken(token, this.jwtSecret);

      const user = await this.dbService.queryOne<User>(
        "SELECT id, email, name, role, isActive, lastLogin, createdAt, updatedAt FROM users WHERE id = ? AND isActive = ?",
        [decoded.userId, true],
      );

      if (!user) {
        return null;
      }

      const { password: _, ...userWithoutPassword } = user;
      return userWithoutPassword;
    } catch (error) {
      this.logger.error("Token verification failed:", error);
      return null;
    }
  }

  async logout(userId: number): Promise<void> {
    try {
      // In a real implementation, you might want to invalidate the token
      // by storing it in a blacklist or using Redis
      this.logger.info("User logged out", { userId });
    } catch (error) {
      this.logger.error("Logout failed:", error);
      throw error;
    }
  }

  async approveUser(userId: number, approvedBy: number): Promise<void> {
    try {
      await this.dbService.execute(
        "UPDATE users SET isApproved = ?, approvedBy = ?, approvedAt = ?, updatedAt = ? WHERE id = ?",
        [true, approvedBy, new Date(), new Date(), userId],
      );

      this.logger.info("User approved", { userId, approvedBy });
    } catch (error) {
      this.logger.error("User approval failed:", error);
      throw error;
    }
  }

  async rejectUser(userId: number, rejectedBy: number): Promise<void> {
    try {
      // Soft delete by deactivating the user
      await this.dbService.execute(
        "UPDATE users SET isActive = ?, isApproved = ?, updatedAt = ? WHERE id = ?",
        [false, false, new Date(), userId],
      );

      this.logger.info("User rejected", { userId, rejectedBy });
    } catch (error) {
      this.logger.error("User rejection failed:", error);
      throw error;
    }
  }

  async getPendingUsers(): Promise<Omit<User, "password">[]> {
    try {
      const users = await this.dbService.query<User>(
        "SELECT id, email, name, role, isActive, isApproved, approvedBy, approvedAt, lastLogin, createdAt, updatedAt FROM users WHERE isApproved = ? AND isActive = ?",
        [false, true],
      );

      return users.map((user) => {
        const { password, ...userWithoutPassword } = user;
        return userWithoutPassword;
      });
    } catch (error) {
      this.logger.error("Get pending users failed:", error);
      throw error;
    }
  }

  async getLoginStats(): Promise<{
    totalUsers: number;
    activeUsers: number;
    approvedUsers: number;
    pendingUsers: number;
    recentLogins: number;
    usersByRole: Record<string, number>;
  }> {
    try {
      // Get total users
      const totalResult = await this.dbService.queryOne<{ total: number }>(
        "SELECT COUNT(*) as total FROM users",
      );

      // Get active users
      const activeResult = await this.dbService.queryOne<{ active: number }>(
        "SELECT COUNT(*) as active FROM users WHERE isActive = ?",
        [true],
      );

      // Get approved users
      const approvedResult = await this.dbService.queryOne<{
        approved: number;
      }>(
        "SELECT COUNT(*) as approved FROM users WHERE isApproved = ? AND isActive = ?",
        [true, true],
      );

      // Get pending users
      const pendingResult = await this.dbService.queryOne<{ pending: number }>(
        "SELECT COUNT(*) as pending FROM users WHERE isApproved = ? AND isActive = ?",
        [false, true],
      );

      // Get recent logins (last 24 hours)
      const recentLoginsResult = await this.dbService.queryOne<{
        recent: number;
      }>("SELECT COUNT(*) as recent FROM users WHERE lastLogin >= ?", [
        new Date(Date.now() - 24 * 60 * 60 * 1000),
      ]);

      // Get users by role
      const roleResults = await this.dbService.query<{
        role: string;
        count: number;
      }>("SELECT role, COUNT(*) as count FROM users GROUP BY role");

      const usersByRole = roleResults.reduce(
        (acc, row) => {
          acc[row.role] = row.count;
          return acc;
        },
        {} as Record<string, number>,
      );

      return {
        totalUsers: totalResult?.total || 0,
        activeUsers: activeResult?.active || 0,
        approvedUsers: approvedResult?.approved || 0,
        pendingUsers: pendingResult?.pending || 0,
        recentLogins: recentLoginsResult?.recent || 0,
        usersByRole,
      };
    } catch (error) {
      this.logger.error("Get login stats failed:", error);
      throw error;
    }
  }
}

export default AuthService;
