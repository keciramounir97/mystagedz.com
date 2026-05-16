import express from "express";
import http from "http";
import { Server as SocketServer } from "socket.io";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import { database } from "./utils/database";
import authRoutes from "./routes/auth.routes";
import adminRoutes from "./routes/admin.routes";
import workspaceRoutes from "./routes/workspace.routes";
import SeedDataService from "./utils/seed-data";
import {
  rateLimitAuth,
  rateLimitGeneral,
} from "./middleware/rateLimit.middleware";
import { logger } from "./utils/logger";

// Load environment variables
dotenv.config();

const app = express();
const httpServer = http.createServer(app);
const PORT = process.env.PORT || 5000;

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
const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: process.env.CORS_CREDENTIALS === "true",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-API-Key",
      "X-Requested-With",
    ],
    exposedHeaders: ["Content-Length", "Content-Type"],
    maxAge: 86400,
  }),
);

// Body parsing middleware
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Compression middleware
app.use(compression());

// Logging middleware
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
} else {
  app.use(morgan("combined"));
}

// Custom logger middleware
app.use(logger.logRequest.bind(logger));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000"), // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "100"), // limit each IP to 100 requests per windowMs
  message: {
    success: false,
    message: "Too many requests from this IP, please try again later.",
    error: "RATE_LIMIT_EXCEEDED",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/api/", limiter);

// Health check endpoint - optimized for cPanel Passenger
app.get("/health", async (req, res) => {
  let dbStatus = "disconnected";
  try {
    await database.query("SELECT 1");
    dbStatus = "connected";
  } catch (error) {
    // Database check failed but server is still running
    dbStatus = "disconnected";
  }

  res.status(200).json({
    success: true,
    message: "Server is running",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
    version: "2.0.0",
    database: dbStatus,
    uptime: process.uptime(),
    node_version: process.version,
    platform: process.platform,
  });
});

// API health check - optimized for cPanel Passenger
app.get("/api/health", async (req, res) => {
  let dbStatus = "disconnected";
  try {
    await database.query("SELECT 1");
    dbStatus = "connected";
  } catch (error) {
    // Database check failed but API is still running
    dbStatus = "disconnected";
  }

  res.status(200).json({
    success: true,
    message: "API is healthy",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
    version: "2.0.0",
    database: dbStatus,
    endpoints: {
      auth: "/api/auth",
      health: "/api/health",
    },
    node_version: process.version,
  });
});

// API routes
app.use("/api/auth", rateLimitAuth, authRoutes);
app.use("/api/admin", rateLimitGeneral, adminRoutes);
app.use("/api", rateLimitGeneral, workspaceRoutes);

// Favicon handler - serve static favicon
app.get("/favicon.ico", (req, res) => {
  res.status(204).end();
});

// Static files for uploads
app.use(
  "/uploads",
  express.static("uploads", {
    maxAge: "1d",
    etag: true,
    lastModified: true,
  }),
);

// 404 handler
app.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    error: "ROUTE_NOT_FOUND",
    path: req.originalUrl,
  });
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

// Track database connection status
let isDatabaseConnected = false;

// Start server
const startServer = async () => {
  try {
    // Try to initialize database (but don't fail if it doesn't connect)
    try {
      await database.initialize();
      isDatabaseConnected = true;
      console.log("✅ Database connected successfully");

      // Seed initial data only if database is connected
      await SeedDataService.seedAllAccounts();
    } catch (dbError: any) {
      console.warn("⚠️ Database connection failed:", dbError.message);
      console.warn(
        "⚠️ Server will start without database - some features may be limited",
      );
      isDatabaseConnected = false;
    }

    httpServer.listen(PORT, () => {
      console.log(`🚀 Server is running on port ${PORT}`);
      console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
      console.log(`📊 Health check: http://localhost:${PORT}/health`);
      console.log(`🔐 API endpoints: http://localhost:${PORT}/api`);
      console.log(`🔌 WebSocket: ws://localhost:${PORT}`);
      console.log(
        `💾 Database: ${isDatabaseConnected ? "Connected" : "Not Connected"}`,
      );

      // Log production credentials for MyStageDz
      if (process.env.NODE_ENV === "production" && isDatabaseConnected) {
        console.log("\n👤 MyStageDz Admin Credentials:");
        console.log("   Email: adminrh@mystagedz.com");
        console.log("   Password: admin2025$");
      }
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

// ─── Socket.IO ──────────────────────────────────────────────
const io = new SocketServer(httpServer, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
  pingInterval: 25000,
  pingTimeout: 20000,
});

io.use((socket, next) => {
  const token =
    socket.handshake.auth?.token ||
    socket.handshake.headers?.authorization?.replace("Bearer ", "");
  if (!token) return next(new Error("Authentication required"));
  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "default-secret-change-me",
    ) as any;
    (socket as any).user = decoded;
    next();
  } catch {
    next(new Error("Invalid token"));
  }
});

io.on("connection", (socket) => {
  const user = (socket as any).user;
  if (!user) return;

  // Join personal room for targeted notifications
  socket.join(`user-${user.userId}`);
  // Join role room for broadcast
  socket.join(`role-${user.role}`);
  // Join chat channel
  socket.join(`chat-student-${user.userId}`);

  console.log(
    `🔌 Socket connected: user=${user.userId} role=${user.role} sid=${socket.id}`,
  );

  socket.on("join-chat", (channel: string) => {
    socket.join(channel);
  });

  socket.on("disconnect", () => {
    console.log(`🔌 Socket disconnected: user=${user.userId}`);
  });
});

// Export database status for health check
export { isDatabaseConnected, io };

startServer();
