"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.JWTService = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const database_1 = require("../utils/database");
const dotenv_1 = __importDefault(require("dotenv"));
const roles_1 = require("../utils/roles");
dotenv_1.default.config();
class JWTService {
    static normalizeUser(row) {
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
            role: (0, roles_1.toPublicRole)(row.role),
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
    static generateAccessToken(user) {
        const payload = {
            userId: user.id,
            email: user.email,
            username: user.username,
            role: user.role,
        };
        const options = {
            expiresIn: this.JWT_EXPIRES_IN,
            issuer: 'prototype-backend',
            audience: 'prototype-frontend',
        };
        return jsonwebtoken_1.default.sign(payload, this.JWT_SECRET, options);
    }
    static generateRefreshToken(user) {
        const payload = {
            userId: user.id,
            type: 'refresh',
        };
        const options = {
            expiresIn: this.JWT_REFRESH_EXPIRES_IN,
            issuer: 'prototype-backend',
            audience: 'prototype-frontend',
        };
        return jsonwebtoken_1.default.sign(payload, this.JWT_SECRET, options);
    }
    static verifyAccessToken(token) {
        try {
            const decoded = jsonwebtoken_1.default.verify(token, this.JWT_SECRET, {
                issuer: 'prototype-backend',
                audience: 'prototype-frontend',
            });
            return decoded;
        }
        catch (error) {
            if (error instanceof jsonwebtoken_1.default.TokenExpiredError) {
                throw new Error('Token expired');
            }
            else if (error instanceof jsonwebtoken_1.default.JsonWebTokenError) {
                throw new Error('Invalid token');
            }
            else {
                throw new Error('Token verification failed');
            }
        }
    }
    static verifyRefreshToken(token) {
        try {
            const decoded = jsonwebtoken_1.default.verify(token, this.JWT_SECRET, {
                issuer: 'prototype-backend',
                audience: 'prototype-frontend',
            });
            if (decoded.type !== 'refresh') {
                throw new Error('Invalid refresh token');
            }
            return { userId: decoded.userId, type: decoded.type };
        }
        catch (error) {
            if (error instanceof jsonwebtoken_1.default.TokenExpiredError) {
                throw new Error('Refresh token expired');
            }
            else if (error instanceof jsonwebtoken_1.default.JsonWebTokenError) {
                throw new Error('Invalid refresh token');
            }
            else {
                throw new Error('Refresh token verification failed');
            }
        }
    }
    static async hashPassword(password) {
        return bcryptjs_1.default.hash(password, this.BCRYPT_ROUNDS);
    }
    static async comparePassword(password, hash) {
        return bcryptjs_1.default.compare(password, hash);
    }
    static async findUserByEmail(email) {
        try {
            const rows = await database_1.database.query('SELECT * FROM users WHERE email = ?', [email]);
            return rows.length > 0 ? this.normalizeUser(rows[0]) : null;
        }
        catch (error) {
            console.error('Error finding user by email:', error);
            throw new Error('Database error');
        }
    }
    static async findUserById(id) {
        try {
            const rows = await database_1.database.query('SELECT * FROM users WHERE id = ?', [id]);
            return rows.length > 0 ? this.normalizeUser(rows[0]) : null;
        }
        catch (error) {
            console.error('Error finding user by ID:', error);
            throw new Error('Database error');
        }
    }
    static async createUser(userData) {
        try {
            const hashedPassword = await this.hashPassword(userData.password);
            const role = (0, roles_1.toStoredRole)(userData.role);
            const result = await database_1.database.query(`
          INSERT INTO users (email, username, first_name, last_name, password_hash, role)
          VALUES (?, ?, ?, ?, ?, ?)
        `, [userData.email, userData.username, userData.firstName, userData.lastName, hashedPassword, role]);
            const newUser = await this.findUserById(result.insertId);
            if (!newUser) {
                throw new Error('Failed to create user');
            }
            return newUser;
        }
        catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                if (error.message.includes('email')) {
                    throw new Error('Email already exists');
                }
                else if (error.message.includes('username')) {
                    throw new Error('Username already exists');
                }
            }
            console.error('Error creating user:', error);
            throw new Error('Failed to create user');
        }
    }
    static async updateLastLogin(userId) {
        try {
            await database_1.database.query('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [userId]);
        }
        catch (error) {
            console.error('Error updating last login:', error);
        }
    }
    static async storeRefreshToken(userId, token) {
        try {
            const tokenHash = await this.hashPassword(token);
            const expiresAt = new Date();
            expiresAt.setDate(expiresAt.getDate() + 30);
            await database_1.database.query('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)', [userId, tokenHash, expiresAt]);
        }
        catch (error) {
            console.error('Error storing refresh token:', error);
            throw new Error('Failed to store refresh token');
        }
    }
    static async validateRefreshToken(userId, token) {
        try {
            const rows = await database_1.database.query('SELECT * FROM refresh_tokens WHERE user_id = ? AND is_revoked = FALSE AND expires_at > CURRENT_TIMESTAMP', [userId]);
            for (const row of rows) {
                const isValid = await this.comparePassword(token, row.token_hash);
                if (isValid) {
                    return true;
                }
            }
            return false;
        }
        catch (error) {
            console.error('Error validating refresh token:', error);
            return false;
        }
    }
    static async revokeRefreshTokens(userId) {
        try {
            await database_1.database.query('UPDATE refresh_tokens SET is_revoked = TRUE WHERE user_id = ?', [userId]);
        }
        catch (error) {
            console.error('Error revoking refresh tokens:', error);
            throw new Error('Failed to revoke refresh tokens');
        }
    }
    static async login(loginData, ipAddress, userAgent) {
        try {
            const user = await this.findUserByEmail(loginData.email);
            if (!user) {
                await this.logLoginAttempt(loginData.email, ipAddress, userAgent, false);
                throw new Error('Invalid credentials');
            }
            const isPasswordValid = await this.comparePassword(loginData.password, user.passwordHash || user.password_hash || '');
            if (!isPasswordValid) {
                await this.logLoginAttempt(loginData.email, ipAddress, userAgent, false);
                throw new Error('Invalid credentials');
            }
            if (!user.isActive) {
                await this.logLoginAttempt(loginData.email, ipAddress, userAgent, false);
                throw new Error('Account is deactivated');
            }
            if (!user.emailVerified) {
                await this.logLoginAttempt(loginData.email, ipAddress, userAgent, false);
                throw new Error('Account pending admin approval');
            }
            const accessToken = this.generateAccessToken(user);
            const refreshToken = this.generateRefreshToken(user);
            await this.storeRefreshToken(user.id, refreshToken);
            await this.updateLastLogin(user.id);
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
        }
        catch (error) {
            throw error;
        }
    }
    static async register(registerData) {
        try {
            if (registerData.password !== registerData.confirmPassword) {
                throw new Error('Passwords do not match');
            }
            const existingUser = await this.findUserByEmail(registerData.email);
            if (existingUser) {
                throw new Error('User already exists');
            }
            const user = await this.createUser(registerData);
            const accessToken = this.generateAccessToken(user);
            const refreshToken = this.generateRefreshToken(user);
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
        }
        catch (error) {
            throw error;
        }
    }
    static async refreshTokens(refreshToken) {
        try {
            const { userId } = this.verifyRefreshToken(refreshToken);
            const isValidToken = await this.validateRefreshToken(userId, refreshToken);
            if (!isValidToken) {
                throw new Error('Invalid refresh token');
            }
            const user = await this.findUserById(userId);
            if (!user || !user.isActive) {
                throw new Error('User not found or inactive');
            }
            const newAccessToken = this.generateAccessToken(user);
            const newRefreshToken = this.generateRefreshToken(user);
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
        }
        catch (error) {
            throw error;
        }
    }
    static async logout(userId) {
        try {
            await this.revokeRefreshTokens(userId);
        }
        catch (error) {
            console.error('Error during logout:', error);
            throw new Error('Logout failed');
        }
    }
    static async logLoginAttempt(email, ipAddress, userAgent, success = false) {
        try {
            await database_1.database.query('INSERT INTO login_attempts (email, ip_address, user_agent, success) VALUES (?, ?, ?, ?)', [email, ipAddress, userAgent, success]);
        }
        catch (error) {
            console.error('Error logging login attempt:', error);
        }
    }
    static getTokenExpirationTime(token) {
        try {
            const decoded = jsonwebtoken_1.default.decode(token);
            if (decoded && decoded.exp) {
                return new Date(decoded.exp * 1000);
            }
            return null;
        }
        catch (error) {
            return null;
        }
    }
    static isTokenExpired(token) {
        const expirationTime = this.getTokenExpirationTime(token);
        if (!expirationTime) {
            return true;
        }
        return expirationTime < new Date();
    }
}
exports.JWTService = JWTService;
JWTService.JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-key';
JWTService.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
JWTService.JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '30d';
JWTService.BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '12');
