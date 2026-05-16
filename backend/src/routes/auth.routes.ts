import { Router, Request, Response } from "express";
import { JWTService } from "../auth/jwt.service";
import {
  authenticateToken,
  optionalAuth,
  selfAccessOrAdmin,
} from "../middleware/auth.middleware";
import {
  LoginRequest,
  RegisterRequest,
  RefreshTokenRequest,
  ChangePasswordRequest,
  UpdateProfileRequest,
  ResetPasswordRequest,
  ConfirmResetPasswordRequest,
} from "../types/auth.types";
import Joi from "joi";
import { toPublicRole } from "../utils/roles";
import { database } from "../utils/database";
import { emailService } from "../index";

const router = Router();

// Validation schemas
const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
});

const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  username: Joi.string().alphanum().min(3).max(30).required(),
  firstName: Joi.string().min(2).max(50).required(),
  lastName: Joi.string().min(2).max(50).required(),
  password: Joi.string().min(6).required(),
  confirmPassword: Joi.string().valid(Joi.ref("password")).required(),
  role: Joi.string()
    .valid(
      "ADMIN_RH",
      "STUDENT",
      "ENCADREUR",
      "super_admin",
      "admin",
      "supervisor",
      "student",
    )
    .optional(),
});

const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required(),
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required(),
  newPassword: Joi.string().min(6).required(),
  confirmNewPassword: Joi.string().valid(Joi.ref("newPassword")).required(),
});

const updateProfileSchema = Joi.object({
  firstName: Joi.string().min(2).max(50),
  lastName: Joi.string().min(2).max(50),
  username: Joi.string().alphanum().min(3).max(30),
});

const resetPasswordSchema = Joi.object({
  email: Joi.string().email().required(),
});

const confirmResetPasswordSchema = Joi.object({
  token: Joi.string().required(),
  newPassword: Joi.string().min(6).required(),
  confirmNewPassword: Joi.string().valid(Joi.ref("newPassword")).required(),
});

// Validation middleware
const validate = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: any) => {
    const { error, value } = schema.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        message: "Validation error",
        error: "VALIDATION_ERROR",
        details: error.details.map((detail) => ({
          field: detail.path.join("."),
          message: detail.message,
        })),
      });
    }
    req.body = value;
    next();
  };
};

// POST /api/auth/register
router.post(
  "/register",
  validate(registerSchema),
  async (req: Request, res: Response) => {
    try {
      const registerData: RegisterRequest = req.body;
      const ipAddress = req.ip || req.connection.remoteAddress || "unknown";
      const userAgent = req.get("User-Agent");

      const result = await JWTService.register(registerData);

      await database
        .query(
          `INSERT INTO notifications (role, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
          [
            "ADMIN_RH",
            "new_signup",
            "Nouvelle inscription",
            `${registerData.firstName} ${registerData.lastName} attend une validation de compte.`,
          ],
        )
        .catch(() => undefined);

      res.status(201).json({
        success: true,
        message: "Registration successful",
        data: {
          user: result.user,
        },
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message || "Registration failed",
        error: "REGISTRATION_FAILED",
      });
    }
  },
);

// POST /api/auth/login
router.post(
  "/login",
  validate(loginSchema),
  async (req: Request, res: Response) => {
    try {
      const loginData: LoginRequest = req.body;
      const ipAddress = req.ip || req.connection.remoteAddress || "unknown";
      const userAgent = req.get("User-Agent");

      const result = await JWTService.login(loginData, ipAddress, userAgent);

      res.json({
        success: true,
        message: "Login successful",
        data: {
          user: result.user,
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
        },
      });
    } catch (error: any) {
      res.status(401).json({
        success: false,
        message: error.message || "Login failed",
        error: "LOGIN_FAILED",
      });
    }
  },
);

// POST /api/auth/refresh
router.post(
  "/refresh",
  validate(refreshTokenSchema),
  async (req: Request, res: Response) => {
    try {
      const { refreshToken }: RefreshTokenRequest = req.body;

      const result = await JWTService.refreshTokens(refreshToken);

      res.json({
        success: true,
        message: "Tokens refreshed successfully",
        data: {
          user: result.user,
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
        },
      });
    } catch (error: any) {
      res.status(401).json({
        success: false,
        message: error.message || "Token refresh failed",
        error: "TOKEN_REFRESH_FAILED",
      });
    }
  },
);

// POST /api/auth/logout
router.post("/logout", authenticateToken, async (req: any, res: Response) => {
  try {
    await JWTService.logout(req.user.userId);
    res.status(204).send();
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error.message || "Logout failed",
      error: "LOGOUT_FAILED",
    });
  }
});

// GET /api/auth/me
router.get("/me", authenticateToken, async (req: any, res: Response) => {
  try {
    const user = await JWTService.findUserById(req.user.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
        error: "USER_NOT_FOUND",
      });
    }

    res.json({
      success: true,
      message: "User profile retrieved successfully",
      data: {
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
      },
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: "Failed to retrieve user profile",
      error: "PROFILE_RETRIEVAL_FAILED",
    });
  }
});

// PUT /api/auth/profile
router.put(
  "/profile",
  authenticateToken,
  validate(updateProfileSchema),
  async (req: any, res: Response) => {
    try {
      const updateData: UpdateProfileRequest = req.body;
      const userId = req.user.userId;

      // Build dynamic update query
      const updateFields: string[] = [];
      const updateValues: any[] = [];

      if (updateData.firstName) {
        updateFields.push("first_name = ?");
        updateValues.push(updateData.firstName);
      }
      if (updateData.lastName) {
        updateFields.push("last_name = ?");
        updateValues.push(updateData.lastName);
      }
      if (updateData.username) {
        updateFields.push("username = ?");
        updateValues.push(updateData.username);
      }

      if (updateFields.length === 0) {
        return res.status(400).json({
          success: false,
          message: "No fields to update",
          error: "NO_UPDATE_FIELDS",
        });
      }

      updateFields.push("updated_at = CURRENT_TIMESTAMP");
      updateValues.push(userId);

      const { database } = require("../utils/database");
      await database.query(
        `UPDATE users SET ${updateFields.join(", ")} WHERE id = ?`,
        updateValues,
      );

      // Get updated user
      const user = await JWTService.findUserById(userId);

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
          error: "USER_NOT_FOUND",
        });
      }

      res.json({
        success: true,
        message: "Profile updated successfully",
        data: {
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
        },
      });
    } catch (error: any) {
      if (error.code === "ER_DUP_ENTRY") {
        if (error.message.includes("username")) {
          return res.status(400).json({
            success: false,
            message: "Username already exists",
            error: "USERNAME_EXISTS",
          });
        }
      }

      res.status(500).json({
        success: false,
        message: error.message || "Profile update failed",
        error: "PROFILE_UPDATE_FAILED",
      });
    }
  },
);

// PUT /api/auth/change-password
router.put(
  "/change-password",
  authenticateToken,
  validate(changePasswordSchema),
  async (req: any, res: Response) => {
    try {
      const { currentPassword, newPassword }: ChangePasswordRequest = req.body;
      const userId = req.user.userId;

      // Get user with password
      const { database } = require("../utils/database");
      const users = (await database.query(
        "SELECT password_hash FROM users WHERE id = ?",
        [userId],
      )) as any[];

      if (users.length === 0) {
        return res.status(404).json({
          success: false,
          message: "User not found",
          error: "USER_NOT_FOUND",
        });
      }

      // Verify current password
      const isCurrentPasswordValid = await JWTService.comparePassword(
        currentPassword,
        users[0].password_hash,
      );
      if (!isCurrentPasswordValid) {
        return res.status(400).json({
          success: false,
          message: "Current password is incorrect",
          error: "INVALID_CURRENT_PASSWORD",
        });
      }

      // Hash new password
      const newPasswordHash = await JWTService.hashPassword(newPassword);

      // Update password
      await database.query(
        "UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [newPasswordHash, userId],
      );

      // Revoke all refresh tokens for this user
      await JWTService.revokeRefreshTokens(userId);

      res.json({
        success: true,
        message: "Password changed successfully",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message || "Password change failed",
        error: "PASSWORD_CHANGE_FAILED",
      });
    }
  },
);

// POST /api/auth/reset-password
router.post(
  "/reset-password",
  validate(resetPasswordSchema),
  async (req: Request, res: Response) => {
    try {
      const { email }: ResetPasswordRequest = req.body;

      // Check if user exists
      const user = await JWTService.findUserByEmail(email);
      if (!user) {
        // Don't reveal if user exists or not for security
        return res.json({
          success: true,
          message:
            "If an account with that email exists, a password reset link has been sent",
        });
      }

      // Generate reset token with embedded user ID for direct lookup
      const rawToken = require("crypto").randomBytes(32).toString("hex");
      const resetToken = `${user.id}:${rawToken}`;
      const resetTokenHash = await JWTService.hashPassword(resetToken);
      const resetExpires = new Date();
      resetExpires.setHours(resetExpires.getHours() + 1); // 1 hour expiry

      // Store reset token
      await database.query(
        "UPDATE users SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?",
        [resetTokenHash, resetExpires, user.id],
      );

      // Send password reset email
      try {
        await emailService.sendPasswordResetEmail(
          email,
          user.firstName || user.first_name || "Utilisateur",
          resetToken,
        );
        console.log(`Password reset email sent to ${email}`);
      } catch (emailError) {
        console.error("Failed to send password reset email:", emailError);
        // Continue anyway - the token is stored, user can try again
      }

      res.status(202).json({
        success: true,
        message:
          "If an account with that email exists, a password reset link has been sent",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message || "Password reset request failed",
        error: "PASSWORD_RESET_REQUEST_FAILED",
      });
    }
  },
);

// POST /api/auth/confirm-reset-password
router.post(
  "/confirm-reset-password",
  validate(confirmResetPasswordSchema),
  async (req: Request, res: Response) => {
    try {
      const { token, newPassword }: ConfirmResetPasswordRequest = req.body;

      // Extract user ID from the reset token (format: userId:randomToken)
      const colonIndex = token.indexOf(":");
      if (colonIndex === -1) {
        return res.status(400).json({
          success: false,
          message: "Invalid reset token format",
          error: "INVALID_RESET_TOKEN",
        });
      }

      const userId = parseInt(token.substring(0, colonIndex), 10);
      if (isNaN(userId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid reset token",
          error: "INVALID_RESET_TOKEN",
        });
      }

      // Direct lookup by user ID
      const { database } = require("../utils/database");
      const users = (await database.query(
        "SELECT id, password_reset_token, password_reset_expires FROM users WHERE id = ? AND password_reset_token IS NOT NULL",
        [userId],
      )) as any[];

      if (users.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid or expired reset token",
          error: "INVALID_RESET_TOKEN",
        });
      }

      const user = users[0];
      const isValidToken = await JWTService.comparePassword(
        token,
        user.password_reset_token,
      );
      if (
        !isValidToken ||
        new Date(user.password_reset_expires) <= new Date()
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid or expired reset token",
          error: "INVALID_RESET_TOKEN",
        });
      }

      // Hash new password
      const newPasswordHash = await JWTService.hashPassword(newPassword);

      // Update password and clear reset token
      await database.query(
        "UPDATE users SET password_hash = ?, password_reset_token = NULL, password_reset_expires = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [newPasswordHash, user.id],
      );

      // Revoke all refresh tokens for this user
      await JWTService.revokeRefreshTokens(user.id);

      res.json({
        success: true,
        message: "Password reset successful",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message || "Password reset confirmation failed",
        error: "PASSWORD_RESET_CONFIRMATION_FAILED",
      });
    }
  },
);

// GET /api/auth/check-token
router.get("/check-token", optionalAuth, (req: any, res: Response) => {
  if (req.user) {
    res.json({
      success: true,
      message: "Token is valid",
      data: {
        user: req.user,
        isValid: true,
      },
    });
  } else {
    res.json({
      success: true,
      message: "No token provided",
      data: {
        user: null,
        isValid: false,
      },
    });
  }
});

// POST /api/auth/delete-account
router.post(
  "/delete-account",
  authenticateToken,
  async (req: any, res: Response) => {
    try {
      const { password } = req.body;
      const userId = req.user.userId;

      if (!password) {
        return res.status(400).json({
          success: false,
          message: "Password is required",
          error: "MISSING_PASSWORD",
        });
      }

      // Get user with password
      const { database } = require("../utils/database");
      const users = (await database.query(
        "SELECT password_hash FROM users WHERE id = ?",
        [userId],
      )) as any[];

      if (users.length === 0) {
        return res.status(404).json({
          success: false,
          message: "User not found",
          error: "USER_NOT_FOUND",
        });
      }

      // Verify password
      const isPasswordValid = await JWTService.comparePassword(
        password,
        users[0].password_hash,
      );
      if (!isPasswordValid) {
        return res.status(400).json({
          success: false,
          message: "Password is incorrect",
          error: "INVALID_PASSWORD",
        });
      }

      // Delete user's data (cascade delete handled by database constraints)
      await database.query("DELETE FROM users WHERE id = ?", [userId]);

      // Revoke all refresh tokens
      await JWTService.revokeRefreshTokens(userId);

      res.json({
        success: true,
        message: "Account deleted successfully",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message || "Account deletion failed",
        error: "ACCOUNT_DELETION_FAILED",
      });
    }
  },
);

export default router;
