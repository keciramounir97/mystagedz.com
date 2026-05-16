import express from "express";
import path from "path";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import { database } from "./utils/database";
import authRoutes from "./routes/auth.routes";
import adminRoutes from "./routes/admin.routes";
import workspaceRoutes from "./routes/workspace.routes";
import SeedDataService from "./utils/seed-data";
import EmailService from "./services/email.service";

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
let isDatabaseConnected = false;
const isProduction = process.env.NODE_ENV === "production";
const performanceEvents: Array<Record<string, any>> = [];
const securityEvents: Array<Record<string, any>> = [];
const errorReports: Array<Record<string, any>> = [];
const apiErrorMessages: Record<number, string> = {
  400: "Bad request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Route not found",
  500: "Internal server error",
};

app.set("trust proxy", 1);

// Security middleware
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
      },
    },
  }),
);

// CORS configuration
const rawCorsOrigin = process.env.CORS_ORIGIN || "";
const allowedOrigins = (
  rawCorsOrigin ||
  "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const isLocalDevOrigin = (origin: string) =>
  /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
const isOriginAllowed = (origin: string) => {
  if (!rawCorsOrigin) return true;
  if (
    allowedOrigins.includes("*") ||
    allowedOrigins.includes(origin) ||
    isLocalDevOrigin(origin)
  )
    return true;

  try {
    const url = new URL(origin);
    return allowedOrigins.some((allowedOrigin) => {
      if (
        !allowedOrigin.startsWith("*.") &&
        !allowedOrigin.startsWith("https://*.") &&
        !allowedOrigin.startsWith("http://*.")
      ) {
        return false;
      }
      const allowedHost = allowedOrigin
        .replace(/^https?:\/\/\*\./, "")
        .replace(/^\*\./, "");
      return (
        url.hostname === allowedHost || url.hostname.endsWith(`.${allowedHost}`)
      );
    });
  } catch {
    return false;
  }
};

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        console.warn(`CORS skipped for origin: ${origin}`);
        callback(null, false);
      }
    },
    credentials: process.env.CORS_CREDENTIALS === "true",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
    allowedHeaders: ["Content-Type", "Authorization", "X-API-Key"],
  }),
);

// Body parsing middleware
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Compression middleware
app.use(compression());

// Cache middleware for static assets
app.use((req, res, next) => {
  if (req.path.startsWith("/uploads/")) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  }
  next();
});

app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// Logging middleware
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
} else {
  app.use(morgan("combined"));
}

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000"), // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "1000"),
  message: {
    success: false,
    message: "Too many requests from this IP, please try again later.",
    error: "RATE_LIMIT_EXCEEDED",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/api/", limiter);

const respondWithApiError = (
  res: express.Response,
  status: 400 | 401 | 403 | 404 | 500,
  path?: string,
) => {
  res.status(status).json({
    success: false,
    message: apiErrorMessages[status],
    error: `HTTP_${status}`,
    ...(path ? { path } : {}),
  });
};

const getHealthSnapshot = () => {
  const healthy = isDatabaseConnected;

  return {
    healthy,
    httpStatus: healthy ? 200 : 503,
    status: healthy ? "ok" : "degraded",
    database: healthy ? "connected" : "disconnected",
  };
};

app.get("/", (req, res) => {
  const health = getHealthSnapshot();
  res.status(200).json({
    app: "StageHub API",
    status: health.status,
    health: "/api/health",
    message: "Use the frontend at the site root; API routes are under /api.",
  });
});

app.get("/api", (req, res) => {
  const health = getHealthSnapshot();
  res.status(200).json({
    app: "StageHub API",
    status: health.status,
    health: "/api/health",
    routes: {
      admin: "/api/admin",
      auth: "/api/auth",
      health: "/api/health",
      errors: "/api/error/:status",
    },
  });
});

// Health check endpoint
app.get("/health", async (req, res) => {
  const health = getHealthSnapshot();
  res.status(health.httpStatus).json({
    success: true,
    message: health.healthy
      ? "Server is healthy"
      : "Server is running with degraded dependencies",
    status: health.status,
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
    version: "2.0.0",
    database: health.database,
    uptime: process.uptime(),
  });
});

// API health check
app.get("/api/health", async (req, res) => {
  const health = getHealthSnapshot();
  res.status(health.httpStatus).json({
    success: true,
    message: health.healthy
      ? "API is healthy"
      : "API is degraded because the database is unavailable",
    status: health.status,
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
    version: "2.0.0",
    database: health.database,
    endpoints: {
      auth: "/api/auth",
      health: "/api/health",
    },
  });
});

[400, 401, 403, 404, 500].forEach((statusCode) => {
  app.get(`/api/error/${statusCode}`, (req, res) => {
    respondWithApiError(
      res,
      statusCode as 400 | 401 | 403 | 404 | 500,
      req.originalUrl,
    );
  });
});

app.post("/api/analytics/performance", (req, res) => {
  performanceEvents.push({
    ...req.body,
    receivedAt: new Date().toISOString(),
  });
  if (performanceEvents.length > 100) {
    performanceEvents.shift();
  }

  res.status(202).json({
    success: true,
    message: "Performance metrics accepted",
  });
});

app.post("/api/security/log", (req, res) => {
  securityEvents.push({
    ...req.body,
    receivedAt: new Date().toISOString(),
  });
  if (securityEvents.length > 100) {
    securityEvents.shift();
  }

  res.status(202).json({
    success: true,
    message: "Security event accepted",
  });
});

app.post("/api/errors/report", (req, res) => {
  errorReports.push({
    ...req.body,
    receivedAt: new Date().toISOString(),
  });
  if (errorReports.length > 100) {
    errorReports.shift();
  }

  res.status(202).json({
    success: true,
    message: "Error report accepted",
  });
});

// Test email endpoint (for testing purposes)
app.post("/api/test-email", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    if (!isEmailServiceInitialized) {
      return res.status(503).json({
        success: false,
        message: "Email service is not available",
      });
    }

    const testToken = "1234567890abcdef";
    const sent = await emailService.sendPasswordResetEmail(
      email,
      "Test User",
      testToken,
    );

    if (sent) {
      res.json({
        success: true,
        message: "Test email sent successfully",
        email,
      });
    } else {
      res.status(500).json({
        success: false,
        message: "Failed to send test email",
      });
    }
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error.message || "Failed to send test email",
    });
  }
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", workspaceRoutes);

// Favicon handler - return 404 to prevent 500 errors
app.get("/favicon.ico", (req, res) => {
  res.status(404).end();
});

// 404 handler
app.use("*", (req, res) => {
  respondWithApiError(res, 404, req.originalUrl);
});

// Global error handler
app.use(
  (
    error: any,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    console.error("Unhandled error:", error);

    // Don't leak error details in production
    const isDevelopment = process.env.NODE_ENV === "development";

    res.status(error.status || 500).json({
      success: false,
      message: error.message || "Internal server error",
      error: "INTERNAL_ERROR",
      ...(isDevelopment && {
        stack: error.stack,
        details: error,
      }),
    });
  },
);

// Graceful shutdown
process.on("SIGTERM", async () => {
  console.log("SIGTERM received, shutting down gracefully");
  await database.close();
  process.exit(0);
});

process.on("SIGINT", async () => {
  console.log("SIGINT received, shutting down gracefully");
  await database.close();
  process.exit(0);
});

// Start server
const emailService = new EmailService();
let isEmailServiceInitialized = false;

// Export email service for use in routes
export { emailService, isEmailServiceInitialized };

const startServer = async () => {
  try {
    // Initialize email service
    try {
      await emailService.initialize();
      isEmailServiceInitialized = true;
      console.log("✅ Email service initialized successfully");
    } catch (emailError: any) {
      console.warn(
        "⚠️ Email service initialization failed:",
        emailError.message,
      );
      console.warn("⚠️ Password reset emails will not be sent");
      isEmailServiceInitialized = false;
    }

    // Try to initialize database (but don't fail if it doesn't connect)
    try {
      await database.initialize();
      isDatabaseConnected = true;
      console.log("✅ Database connected successfully");

      if (!isProduction || process.env.SEED_ON_STARTUP === "true") {
        await SeedDataService.seedAllAccounts();
      }
    } catch (dbError: any) {
      console.warn("⚠️ Database connection failed:", dbError.message);
      console.warn(
        "⚠️ Server will start without database - some features may be limited",
      );
      isDatabaseConnected = false;
      if (isProduction) {
        console.error(
          "Production startup aborted because the database is unavailable.",
        );
        process.exit(1);
      }
    }

    app.listen(PORT, () => {
      console.log(`🚀 Server is running on port ${PORT}`);
      console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
      console.log(`📊 Health check: http://localhost:${PORT}/health`);
      console.log(`🔐 API endpoints: http://localhost:${PORT}/api`);
      console.log(
        `💾 Database: ${isDatabaseConnected ? "Connected" : "Not Connected"}`,
      );
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

// Export database status for health check
export { isDatabaseConnected };

startServer();
