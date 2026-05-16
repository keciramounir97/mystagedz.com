"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const jwt_service_1 = require("../auth/jwt.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const joi_1 = __importDefault(require("joi"));
const database_1 = require("../utils/database");
const index_1 = require("../index");
const router = (0, express_1.Router)();
const loginSchema = joi_1.default.object({
    email: joi_1.default.string().email().required(),
    password: joi_1.default.string().min(6).required(),
});
const registerSchema = joi_1.default.object({
    email: joi_1.default.string().email().required(),
    username: joi_1.default.string().alphanum().min(3).max(30).required(),
    firstName: joi_1.default.string().min(2).max(50).required(),
    lastName: joi_1.default.string().min(2).max(50).required(),
    password: joi_1.default.string().min(6).required(),
    confirmPassword: joi_1.default.string().valid(joi_1.default.ref("password")).required(),
    role: joi_1.default.string()
        .valid("ADMIN_RH", "STUDENT", "ENCADREUR", "super_admin", "admin", "supervisor", "student")
        .optional(),
});
const refreshTokenSchema = joi_1.default.object({
    refreshToken: joi_1.default.string().required(),
});
const changePasswordSchema = joi_1.default.object({
    currentPassword: joi_1.default.string().required(),
    newPassword: joi_1.default.string().min(6).required(),
    confirmNewPassword: joi_1.default.string().valid(joi_1.default.ref("newPassword")).required(),
});
const updateProfileSchema = joi_1.default.object({
    firstName: joi_1.default.string().min(2).max(50),
    lastName: joi_1.default.string().min(2).max(50),
    username: joi_1.default.string().alphanum().min(3).max(30),
});
const resetPasswordSchema = joi_1.default.object({
    email: joi_1.default.string().email().required(),
});
const confirmResetPasswordSchema = joi_1.default.object({
    token: joi_1.default.string().required(),
    newPassword: joi_1.default.string().min(6).required(),
    confirmNewPassword: joi_1.default.string().valid(joi_1.default.ref("newPassword")).required(),
});
const validate = (schema) => {
    return (req, res, next) => {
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
router.post("/register", validate(registerSchema), async (req, res) => {
    try {
        const registerData = req.body;
        const ipAddress = req.ip || req.connection.remoteAddress || "unknown";
        const userAgent = req.get("User-Agent");
        const result = await jwt_service_1.JWTService.register(registerData);
        await database_1.database
            .query(`INSERT INTO notifications (role, type, title, message, created_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`, [
            "ADMIN_RH",
            "new_signup",
            "Nouvelle inscription",
            `${registerData.firstName} ${registerData.lastName} attend une validation de compte.`,
        ])
            .catch(() => undefined);
        res.status(201).json({
            success: true,
            message: "Registration successful",
            data: {
                user: result.user,
            },
        });
    }
    catch (error) {
        res.status(400).json({
            success: false,
            message: error.message || "Registration failed",
            error: "REGISTRATION_FAILED",
        });
    }
});
router.post("/login", validate(loginSchema), async (req, res) => {
    try {
        const loginData = req.body;
        const ipAddress = req.ip || req.connection.remoteAddress || "unknown";
        const userAgent = req.get("User-Agent");
        const result = await jwt_service_1.JWTService.login(loginData, ipAddress, userAgent);
        res.json({
            success: true,
            message: "Login successful",
            data: {
                user: result.user,
                accessToken: result.accessToken,
                refreshToken: result.refreshToken,
            },
        });
    }
    catch (error) {
        res.status(401).json({
            success: false,
            message: error.message || "Login failed",
            error: "LOGIN_FAILED",
        });
    }
});
router.post("/refresh", validate(refreshTokenSchema), async (req, res) => {
    try {
        const { refreshToken } = req.body;
        const result = await jwt_service_1.JWTService.refreshTokens(refreshToken);
        res.json({
            success: true,
            message: "Tokens refreshed successfully",
            data: {
                user: result.user,
                accessToken: result.accessToken,
                refreshToken: result.refreshToken,
            },
        });
    }
    catch (error) {
        res.status(401).json({
            success: false,
            message: error.message || "Token refresh failed",
            error: "TOKEN_REFRESH_FAILED",
        });
    }
});
router.post("/logout", auth_middleware_1.authenticateToken, async (req, res) => {
    try {
        await jwt_service_1.JWTService.logout(req.user.userId);
        res.status(204).send();
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Logout failed",
            error: "LOGOUT_FAILED",
        });
    }
});
router.get("/me", auth_middleware_1.authenticateToken, async (req, res) => {
    try {
        const user = await jwt_service_1.JWTService.findUserById(req.user.userId);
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
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to retrieve user profile",
            error: "PROFILE_RETRIEVAL_FAILED",
        });
    }
});
router.put("/profile", auth_middleware_1.authenticateToken, validate(updateProfileSchema), async (req, res) => {
    try {
        const updateData = req.body;
        const userId = req.user.userId;
        const updateFields = [];
        const updateValues = [];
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
        await database.query(`UPDATE users SET ${updateFields.join(", ")} WHERE id = ?`, updateValues);
        const user = await jwt_service_1.JWTService.findUserById(userId);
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
    }
    catch (error) {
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
});
router.put("/change-password", auth_middleware_1.authenticateToken, validate(changePasswordSchema), async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const userId = req.user.userId;
        const { database } = require("../utils/database");
        const users = (await database.query("SELECT password_hash FROM users WHERE id = ?", [userId]));
        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found",
                error: "USER_NOT_FOUND",
            });
        }
        const isCurrentPasswordValid = await jwt_service_1.JWTService.comparePassword(currentPassword, users[0].password_hash);
        if (!isCurrentPasswordValid) {
            return res.status(400).json({
                success: false,
                message: "Current password is incorrect",
                error: "INVALID_CURRENT_PASSWORD",
            });
        }
        const newPasswordHash = await jwt_service_1.JWTService.hashPassword(newPassword);
        await database.query("UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [newPasswordHash, userId]);
        await jwt_service_1.JWTService.revokeRefreshTokens(userId);
        res.json({
            success: true,
            message: "Password changed successfully",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Password change failed",
            error: "PASSWORD_CHANGE_FAILED",
        });
    }
});
router.post("/reset-password", validate(resetPasswordSchema), async (req, res) => {
    try {
        const { email } = req.body;
        const user = await jwt_service_1.JWTService.findUserByEmail(email);
        if (!user) {
            return res.json({
                success: true,
                message: "If an account with that email exists, a password reset link has been sent",
            });
        }
        const rawToken = require("crypto").randomBytes(32).toString("hex");
        const resetToken = `${user.id}:${rawToken}`;
        const resetTokenHash = await jwt_service_1.JWTService.hashPassword(resetToken);
        const resetExpires = new Date();
        resetExpires.setHours(resetExpires.getHours() + 1);
        await database_1.database.query("UPDATE users SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?", [resetTokenHash, resetExpires, user.id]);
        try {
            await index_1.emailService.sendPasswordResetEmail(email, user.firstName || user.first_name || "Utilisateur", resetToken);
            console.log(`Password reset email sent to ${email}`);
        }
        catch (emailError) {
            console.error("Failed to send password reset email:", emailError);
        }
        res.status(202).json({
            success: true,
            message: "If an account with that email exists, a password reset link has been sent",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Password reset request failed",
            error: "PASSWORD_RESET_REQUEST_FAILED",
        });
    }
});
router.post("/confirm-reset-password", validate(confirmResetPasswordSchema), async (req, res) => {
    try {
        const { token, newPassword } = req.body;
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
        const { database } = require("../utils/database");
        const users = (await database.query("SELECT id, password_reset_token, password_reset_expires FROM users WHERE id = ? AND password_reset_token IS NOT NULL", [userId]));
        if (users.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid or expired reset token",
                error: "INVALID_RESET_TOKEN",
            });
        }
        const user = users[0];
        const isValidToken = await jwt_service_1.JWTService.comparePassword(token, user.password_reset_token);
        if (!isValidToken ||
            new Date(user.password_reset_expires) <= new Date()) {
            return res.status(400).json({
                success: false,
                message: "Invalid or expired reset token",
                error: "INVALID_RESET_TOKEN",
            });
        }
        const newPasswordHash = await jwt_service_1.JWTService.hashPassword(newPassword);
        await database.query("UPDATE users SET password_hash = ?, password_reset_token = NULL, password_reset_expires = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [newPasswordHash, user.id]);
        await jwt_service_1.JWTService.revokeRefreshTokens(user.id);
        res.json({
            success: true,
            message: "Password reset successful",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Password reset confirmation failed",
            error: "PASSWORD_RESET_CONFIRMATION_FAILED",
        });
    }
});
router.get("/check-token", auth_middleware_1.optionalAuth, (req, res) => {
    if (req.user) {
        res.json({
            success: true,
            message: "Token is valid",
            data: {
                user: req.user,
                isValid: true,
            },
        });
    }
    else {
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
router.post("/delete-account", auth_middleware_1.authenticateToken, async (req, res) => {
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
        const { database } = require("../utils/database");
        const users = (await database.query("SELECT password_hash FROM users WHERE id = ?", [userId]));
        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found",
                error: "USER_NOT_FOUND",
            });
        }
        const isPasswordValid = await jwt_service_1.JWTService.comparePassword(password, users[0].password_hash);
        if (!isPasswordValid) {
            return res.status(400).json({
                success: false,
                message: "Password is incorrect",
                error: "INVALID_PASSWORD",
            });
        }
        await database.query("DELETE FROM users WHERE id = ?", [userId]);
        await jwt_service_1.JWTService.revokeRefreshTokens(userId);
        res.json({
            success: true,
            message: "Account deleted successfully",
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Account deletion failed",
            error: "ACCOUNT_DELETION_FAILED",
        });
    }
});
exports.default = router;
