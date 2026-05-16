import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { database } from '../utils/database';
import { User, JWTPayload, LoginRequest, RegisterRequest, AuthResponse } from '../types/auth.types';
import dotenv from 'dotenv';
import { toPublicRole, toStoredRole } from '../utils/roles';

dotenv.config();

export class JWTService {
  private static readonly JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-key';
  private static readonly JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
  private static readonly JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '30d';
  private static readonly BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '12');

  private static normalizeUser(row: any): User {
    return {
      ...row,
      id: row.id,
      email: row.email,
      username: row.username,
      passwordHash: row.passwordHash || row.password_hash,
      password_hash: row.password_hash || row.passwordHash,
      firstName: row.firstName || row.first_name || (row.name ? row.name.split(' ')[0] : ''),
      first_name: row.first_name || row.firstName || (row.name ? row.name.split(' ')[0] : ''),
      lastName: row.lastName || row.last_name || (row.name ? row.name.split(' ').slice(1).join(' ') : ''),
      last_name: row.last_name || row.lastName || (row.name ? row.name.split(' ').slice(1).join(' ') : ''),
      name: row.name || `${row.first_name || ''} ${row.last_name || ''}`.trim(),
      role: toPublicRole(row.role),
      isActive: row.isActive ?? (row.is_active !== undefined ? Boolean(row.is_active) : true),
      is_active: row.is_active ?? row.isActive ?? true,
      emailVerified: row.emailVerified ?? Boolean(row.email_verified),
      email_verified: row.email_verified ?? row.emailVerified,
      createdAt: row.createdAt || row.created_at,
      created_at: row.created_at || row.createdAt,
      updatedAt: row.updatedAt || row.updated_at,
      updated_at: row.updated_at || row.updatedAt,
      lastLogin: row.lastLogin || row.last_login,
      last_login: row.last_login || row.lastLogin,
    };
  }

  // Generate access token
  public static generateAccessToken(user: User): string {
    const payload: Omit<JWTPayload, 'iat' | 'exp'> = {
      userId: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
    };

    const options: SignOptions = {
      expiresIn: this.JWT_EXPIRES_IN,
      issuer: 'prototype-backend',
      audience: 'prototype-frontend',
    } as SignOptions;

    return jwt.sign(payload, this.JWT_SECRET, options);
  }

  // Generate refresh token
  public static generateRefreshToken(user: User): string {
    const payload = {
      userId: user.id,
      type: 'refresh',
    };

    const options: SignOptions = {
      expiresIn: this.JWT_REFRESH_EXPIRES_IN,
      issuer: 'prototype-backend',
      audience: 'prototype-frontend',
    } as SignOptions;

    return jwt.sign(payload, this.JWT_SECRET, options);
  }

  // Verify access token
  public static verifyAccessToken(token: string): JWTPayload {
    try {
      const decoded = jwt.verify(token, this.JWT_SECRET, {
        issuer: 'prototype-backend',
        audience: 'prototype-frontend',
      }) as JWTPayload;

      return decoded;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new Error('Token expired');
      } else if (error instanceof jwt.JsonWebTokenError) {
        throw new Error('Invalid token');
      } else {
        throw new Error('Token verification failed');
      }
    }
  }

  // Verify refresh token
  public static verifyRefreshToken(token: string): { userId: number; type: string } {
    try {
      const decoded = jwt.verify(token, this.JWT_SECRET, {
        issuer: 'prototype-backend',
        audience: 'prototype-frontend',
      }) as any;

      if (decoded.type !== 'refresh') {
        throw new Error('Invalid refresh token');
      }

      return { userId: decoded.userId, type: decoded.type };
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new Error('Refresh token expired');
      } else if (error instanceof jwt.JsonWebTokenError) {
        throw new Error('Invalid refresh token');
      } else {
        throw new Error('Refresh token verification failed');
      }
    }
  }

  // Hash password
  public static async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, this.BCRYPT_ROUNDS);
  }

  // Compare password
  public static async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  // Find user by email
  public static async findUserByEmail(email: string): Promise<User | null> {
    try {
      const rows = await database.query(
        'SELECT * FROM users WHERE email = ?',
        [email]
      ) as User[];

      return rows.length > 0 ? this.normalizeUser(rows[0]) : null;
    } catch (error) {
      console.error('Error finding user by email:', error);
      throw new Error('Database error');
    }
  }

  // Find user by ID
  public static async findUserById(id: number): Promise<User | null> {
    try {
      const rows = await database.query(
        'SELECT * FROM users WHERE id = ?',
        [id]
      ) as User[];

      return rows.length > 0 ? this.normalizeUser(rows[0]) : null;
    } catch (error) {
      console.error('Error finding user by ID:', error);
      throw new Error('Database error');
    }
  }

  // Create user
  public static async createUser(userData: RegisterRequest): Promise<User> {
    try {
      const hashedPassword = await this.hashPassword(userData.password);
      const role = toStoredRole(userData.role);

      const result = await database.query(
        `
          INSERT INTO users (email, username, first_name, last_name, password_hash, role)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        [userData.email, userData.username, userData.firstName, userData.lastName, hashedPassword, role]
      ) as any;

      const newUser = await this.findUserById(result.insertId);
      if (!newUser) {
        throw new Error('Failed to create user');
      }

      return newUser;
    } catch (error: any) {
      if (error.code === 'ER_DUP_ENTRY') {
        if (error.message.includes('email')) {
          throw new Error('Email already exists');
        } else if (error.message.includes('username')) {
          throw new Error('Username already exists');
        }
      }
      console.error('Error creating user:', error);
      throw new Error('Failed to create user');
    }
  }

  // Update last login
  public static async updateLastLogin(userId: number): Promise<void> {
    try {
      await database.query(
        'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?',
        [userId]
      );
    } catch (error) {
      console.error('Error updating last login:', error);
      // Don't throw error as this is not critical
    }
  }

  // Store refresh token
  public static async storeRefreshToken(userId: number, token: string): Promise<void> {
    try {
      const tokenHash = await this.hashPassword(token);
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30); // 30 days from now

      await database.query(
        'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
        [userId, tokenHash, expiresAt]
      );
    } catch (error) {
      console.error('Error storing refresh token:', error);
      throw new Error('Failed to store refresh token');
    }
  }

  // Validate refresh token
  public static async validateRefreshToken(userId: number, token: string): Promise<boolean> {
    try {
      const rows = await database.query(
        'SELECT * FROM refresh_tokens WHERE user_id = ? AND is_revoked = FALSE AND expires_at > CURRENT_TIMESTAMP',
        [userId]
      ) as any[];

      for (const row of rows) {
        const isValid = await this.comparePassword(token, row.token_hash);
        if (isValid) {
          return true;
        }
      }

      return false;
    } catch (error) {
      console.error('Error validating refresh token:', error);
      return false;
    }
  }

  // Revoke refresh tokens
  public static async revokeRefreshTokens(userId: number): Promise<void> {
    try {
      await database.query(
        'UPDATE refresh_tokens SET is_revoked = TRUE WHERE user_id = ?',
        [userId]
      );
    } catch (error) {
      console.error('Error revoking refresh tokens:', error);
      throw new Error('Failed to revoke refresh tokens');
    }
  }

  // Login user
  public static async login(loginData: LoginRequest, ipAddress: string, userAgent?: string): Promise<AuthResponse> {
    try {
      // Find user
      const user = await this.findUserByEmail(loginData.email);
      if (!user) {
        await this.logLoginAttempt(loginData.email, ipAddress, userAgent, false);
        throw new Error('Invalid credentials');
      }

      // Check password
      const isPasswordValid = await this.comparePassword(loginData.password, user.passwordHash || user.password_hash || '');
      if (!isPasswordValid) {
        await this.logLoginAttempt(loginData.email, ipAddress, userAgent, false);
        throw new Error('Invalid credentials');
      }

      // Check if user is active
      if (!user.isActive) {
        await this.logLoginAttempt(loginData.email, ipAddress, userAgent, false);
        throw new Error('Account is deactivated');
      }

      if (!user.emailVerified) {
        await this.logLoginAttempt(loginData.email, ipAddress, userAgent, false);
        throw new Error('Account pending admin approval');
      }

      // Generate tokens
      const accessToken = this.generateAccessToken(user);
      const refreshToken = this.generateRefreshToken(user);

      // Store refresh token
      await this.storeRefreshToken(user.id, refreshToken);

      // Update last login
      await this.updateLastLogin(user.id);

      // Log successful login
      await this.logLoginAttempt(loginData.email, ipAddress, userAgent, true);

      return {
        success: true,
        message: 'Login successful',
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          isActive: user.isActive,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
          lastLogin: user.lastLogin,
        },
        accessToken,
        refreshToken,
      };
    } catch (error: any) {
      throw error;
    }
  }

  // Register user
  public static async register(registerData: RegisterRequest): Promise<AuthResponse> {
    try {
      // Validate passwords match
      if (registerData.password !== registerData.confirmPassword) {
        throw new Error('Passwords do not match');
      }

      // Check if user already exists
      const existingUser = await this.findUserByEmail(registerData.email);
      if (existingUser) {
        throw new Error('User already exists');
      }

      // Create user
      const user = await this.createUser(registerData);

      // Generate tokens
      const accessToken = this.generateAccessToken(user);
      const refreshToken = this.generateRefreshToken(user);

      // Store refresh token
      await this.storeRefreshToken(user.id, refreshToken);

      return {
        success: true,
        message: 'Registration successful',
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          isActive: user.isActive,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
          lastLogin: user.lastLogin,
        },
        accessToken,
        refreshToken,
      };
    } catch (error: any) {
      throw error;
    }
  }

  // Refresh tokens
  public static async refreshTokens(refreshToken: string): Promise<AuthResponse> {
    try {
      // Verify refresh token
      const { userId } = this.verifyRefreshToken(refreshToken);

      // Validate refresh token in database
      const isValidToken = await this.validateRefreshToken(userId, refreshToken);
      if (!isValidToken) {
        throw new Error('Invalid refresh token');
      }

      // Find user
      const user = await this.findUserById(userId);
      if (!user || !user.isActive) {
        throw new Error('User not found or inactive');
      }

      // Generate new tokens
      const newAccessToken = this.generateAccessToken(user);
      const newRefreshToken = this.generateRefreshToken(user);

      // Store new refresh token
      await this.storeRefreshToken(user.id, newRefreshToken);

      return {
        success: true,
        message: 'Tokens refreshed successfully',
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          isActive: user.isActive,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
          lastLogin: user.lastLogin,
        },
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
      };
    } catch (error: any) {
      throw error;
    }
  }

  // Logout user
  public static async logout(userId: number): Promise<void> {
    try {
      await this.revokeRefreshTokens(userId);
    } catch (error) {
      console.error('Error during logout:', error);
      throw new Error('Logout failed');
    }
  }

  // Log login attempt
  private static async logLoginAttempt(email: string, ipAddress: string, userAgent?: string, success: boolean = false): Promise<void> {
    try {
      await database.query(
        'INSERT INTO login_attempts (email, ip_address, user_agent, success) VALUES (?, ?, ?, ?)',
        [email, ipAddress, userAgent, success]
      );
    } catch (error) {
      console.error('Error logging login attempt:', error);
      // Don't throw error as this is not critical
    }
  }

  // Get token expiration time
  public static getTokenExpirationTime(token: string): Date | null {
    try {
      const decoded = jwt.decode(token) as any;
      if (decoded && decoded.exp) {
        return new Date(decoded.exp * 1000);
      }
      return null;
    } catch (error) {
      return null;
    }
  }

  // Check if token is expired
  public static isTokenExpired(token: string): boolean {
    const expirationTime = this.getTokenExpirationTime(token);
    if (!expirationTime) {
      return true;
    }
    return expirationTime < new Date();
  }
}
