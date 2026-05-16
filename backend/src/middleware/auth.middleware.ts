import { Request, Response, NextFunction } from "express";
import { JWTService } from "../auth/jwt.service";
import { JWTPayload } from "../types/auth.types";
import { isAdminRole, toPublicRole } from "../utils/roles";

// Extend Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: JWTPayload;
    }
  }
}

export interface AuthenticatedRequest extends Request {
  user: JWTPayload;
}

// Authentication middleware
export const authenticateToken = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(" ")[1]; // Bearer TOKEN

    if (!token) {
      res.status(401).json({
        success: false,
        message: "Access token required",
        error: "MISSING_TOKEN",
      });
      return;
    }

    // Verify token
    const decoded = JWTService.verifyAccessToken(token);

    // Check if token is expired (additional check)
    if (JWTService.isTokenExpired(token)) {
      res.status(401).json({
        success: false,
        message: "Token expired",
        error: "TOKEN_EXPIRED",
      });
      return;
    }

    // Add user payload to request
    req.user = decoded;
    next();
  } catch (error: any) {
    if (error.message === "Token expired") {
      res.status(401).json({
        success: false,
        message: "Token expired",
        error: "TOKEN_EXPIRED",
      });
    } else if (error.message === "Invalid token") {
      res.status(401).json({
        success: false,
        message: "Invalid token",
        error: "INVALID_TOKEN",
      });
    } else {
      res.status(401).json({
        success: false,
        message: "Authentication failed",
        error: "AUTHENTICATION_FAILED",
      });
    }
  }
};

// Role-based authorization middleware
export const authorize = (roles: string[]) => {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
        error: "AUTHENTICATION_REQUIRED",
      });
      return;
    }

    const currentRole = toPublicRole(req.user.role);
    const allowedRoles = roles.map((role) => toPublicRole(role));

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

// Optional authentication (doesn't fail if no token)
export const optionalAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(" ")[1];

    if (token) {
      const decoded = JWTService.verifyAccessToken(token);
      req.user = decoded;
    }
  } catch (error) {
    // Ignore errors for optional auth
    // User will be undefined if token is invalid
  }

  next();
};

// Admin-only middleware
export const adminOnly = authorize(["ADMIN_RH"]);

// Self-access middleware (users can only access their own resources)
export const selfAccessOrAdmin = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void => {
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

  // Admin can access any resource
  if (isAdminRole(req.user.role)) {
    next();
    return;
  }

  // Users can only access their own resources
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

// API key authentication (for service-to-service communication)
export const authenticateApiKey = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  const apiKey = req.headers["x-api-key"] as string;

  if (!apiKey) {
    res.status(401).json({
      success: false,
      message: "API key required",
      error: "MISSING_API_KEY",
    });
    return;
  }

  // In a real application, you would validate the API key against a database
  // For now, we'll use a simple environment variable check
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

// Rate limiting middleware (basic implementation)
export const rateLimit = (maxRequests: number, windowMs: number) => {
  const requests = new Map<string, { count: number; resetTime: number }>();

  // Periodic cleanup to prevent unbounded memory growth
  const cleanupInterval = setInterval(
    () => {
      const now = Date.now();
      for (const [key, data] of requests) {
        if (now > data.resetTime) {
          requests.delete(key);
        }
      }
    },
    Math.max(windowMs, 60000),
  );

  // Allow the timer to not block process exit
  if (cleanupInterval.unref) {
    cleanupInterval.unref();
  }

  return (req: Request, res: Response, next: NextFunction): void => {
    const clientId = req.ip || "unknown";
    const now = Date.now();
    const clientData = requests.get(clientId);

    if (!clientData || now > clientData.resetTime) {
      // New window or expired window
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

    // Increment request count
    clientData.count++;
    next();
  };
};

// Validate user is active
export const requireActiveUser = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
        error: "AUTHENTICATION_REQUIRED",
      });
      return;
    }

    const user = await JWTService.findUserById(req.user.userId);

    if (!user || !user.isActive) {
      res.status(403).json({
        success: false,
        message: "Account is deactivated",
        error: "ACCOUNT_DEACTIVATED",
      });
      return;
    }

    next();
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: "INTERNAL_ERROR",
    });
  }
};

// Email verification middleware
export const requireEmailVerification = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
        error: "AUTHENTICATION_REQUIRED",
      });
      return;
    }

    const user = await JWTService.findUserById(req.user.userId);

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
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: "INTERNAL_ERROR",
    });
  }
};
