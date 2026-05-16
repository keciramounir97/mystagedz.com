"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireEmailVerification = exports.requireActiveUser = exports.rateLimit = exports.authenticateApiKey = exports.selfAccessOrAdmin = exports.adminOnly = exports.optionalAuth = exports.authorize = exports.authenticateToken = void 0;
const jwt_service_1 = require("../auth/jwt.service");
const roles_1 = require("../utils/roles");
const authenticateToken = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.split(" ")[1];
        if (!token) {
            res.status(401).json({
                success: false,
                message: "Access token required",
                error: "MISSING_TOKEN",
            });
            return;
        }
        const decoded = jwt_service_1.JWTService.verifyAccessToken(token);
        if (jwt_service_1.JWTService.isTokenExpired(token)) {
            res.status(401).json({
                success: false,
                message: "Token expired",
                error: "TOKEN_EXPIRED",
            });
            return;
        }
        req.user = decoded;
        next();
    }
    catch (error) {
        if (error.message === "Token expired") {
            res.status(401).json({
                success: false,
                message: "Token expired",
                error: "TOKEN_EXPIRED",
            });
        }
        else if (error.message === "Invalid token") {
            res.status(401).json({
                success: false,
                message: "Invalid token",
                error: "INVALID_TOKEN",
            });
        }
        else {
            res.status(401).json({
                success: false,
                message: "Authentication failed",
                error: "AUTHENTICATION_FAILED",
            });
        }
    }
};
exports.authenticateToken = authenticateToken;
const authorize = (roles) => {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({
                success: false,
                message: "Authentication required",
                error: "AUTHENTICATION_REQUIRED",
            });
            return;
        }
        const currentRole = (0, roles_1.toPublicRole)(req.user.role);
        const allowedRoles = roles.map((role) => (0, roles_1.toPublicRole)(role));
        if (!allowedRoles.includes(currentRole)) {
            res.status(403).json({
                success: false,
                message: "Insufficient permissions",
                error: "INSUFFICIENT_PERMISSIONS",
                errors: [
                    {
                        field: "role",
                        message: `Required role: ${allowedRoles.join(", ")}`,
                    },
                ],
            });
            return;
        }
        next();
    };
};
exports.authorize = authorize;
const optionalAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.split(" ")[1];
        if (token) {
            const decoded = jwt_service_1.JWTService.verifyAccessToken(token);
            req.user = decoded;
        }
    }
    catch (error) {
    }
    next();
};
exports.optionalAuth = optionalAuth;
exports.adminOnly = (0, exports.authorize)(["ADMIN_RH"]);
const selfAccessOrAdmin = (req, res, next) => {
    if (!req.user) {
        res.status(401).json({
            success: false,
            message: "Authentication required",
            error: "AUTHENTICATION_REQUIRED",
        });
        return;
    }
    const targetUserId = parseInt(req.params.userId || req.params.id);
    const currentUserId = req.user.userId;
    if ((0, roles_1.isAdminRole)(req.user.role)) {
        next();
        return;
    }
    if (targetUserId !== currentUserId) {
        res.status(403).json({
            success: false,
            message: "Access denied: You can only access your own resources",
            error: "SELF_ACCESS_DENIED",
        });
        return;
    }
    next();
};
exports.selfAccessOrAdmin = selfAccessOrAdmin;
const authenticateApiKey = (req, res, next) => {
    const apiKey = req.headers["x-api-key"];
    if (!apiKey) {
        res.status(401).json({
            success: false,
            message: "API key required",
            error: "MISSING_API_KEY",
        });
        return;
    }
    const validApiKey = process.env.API_KEY;
    if (!validApiKey || apiKey !== validApiKey) {
        res.status(401).json({
            success: false,
            message: "Invalid API key",
            error: "INVALID_API_KEY",
        });
        return;
    }
    next();
};
exports.authenticateApiKey = authenticateApiKey;
const rateLimit = (maxRequests, windowMs) => {
    const requests = new Map();
    const cleanupInterval = setInterval(() => {
        const now = Date.now();
        for (const [key, data] of requests) {
            if (now > data.resetTime) {
                requests.delete(key);
            }
        }
    }, Math.max(windowMs, 60000));
    if (cleanupInterval.unref) {
        cleanupInterval.unref();
    }
    return (req, res, next) => {
        const clientId = req.ip || "unknown";
        const now = Date.now();
        const clientData = requests.get(clientId);
        if (!clientData || now > clientData.resetTime) {
            requests.set(clientId, {
                count: 1,
                resetTime: now + windowMs,
            });
            next();
            return;
        }
        if (clientData.count >= maxRequests) {
            res.status(429).json({
                success: false,
                message: "Too many requests",
                error: "RATE_LIMIT_EXCEEDED",
                retryAfter: Math.ceil((clientData.resetTime - now) / 1000),
            });
            return;
        }
        clientData.count++;
        next();
    };
};
exports.rateLimit = rateLimit;
const requireActiveUser = async (req, res, next) => {
    try {
        if (!req.user) {
            res.status(401).json({
                success: false,
                message: "Authentication required",
                error: "AUTHENTICATION_REQUIRED",
            });
            return;
        }
        const user = await jwt_service_1.JWTService.findUserById(req.user.userId);
        if (!user || !user.isActive) {
            res.status(403).json({
                success: false,
                message: "Account is deactivated",
                error: "ACCOUNT_DEACTIVATED",
            });
            return;
        }
        next();
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: "Internal server error",
            error: "INTERNAL_ERROR",
        });
    }
};
exports.requireActiveUser = requireActiveUser;
const requireEmailVerification = async (req, res, next) => {
    try {
        if (!req.user) {
            res.status(401).json({
                success: false,
                message: "Authentication required",
                error: "AUTHENTICATION_REQUIRED",
            });
            return;
        }
        const user = await jwt_service_1.JWTService.findUserById(req.user.userId);
        if (!user) {
            res.status(404).json({
                success: false,
                message: "User not found",
                error: "USER_NOT_FOUND",
            });
            return;
        }
        if (!user.emailVerified) {
            res.status(403).json({
                success: false,
                message: "Email verification required",
                error: "EMAIL_NOT_VERIFIED",
            });
            return;
        }
        next();
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: "Internal server error",
            error: "INTERNAL_ERROR",
        });
    }
};
exports.requireEmailVerification = requireEmailVerification;
