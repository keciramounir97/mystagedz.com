import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import QuantumAuditor from "./utils/api-auditor-quantum";

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Initialize Quantum Auditor
const quantumAuditor = new QuantumAuditor();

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
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
    credentials: process.env.CORS_CREDENTIALS === "true",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-API-Key"],
  }),
);

// Body parsing middleware
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Compression middleware
app.use(compression());

// Quantum logging middleware
app.use((req, res, next) => {
  const startTime = performance.now();
  
  res.on('finish', () => {
    quantumAuditor.logRequest(req, res, startTime);
  });
  
  next();
});

// Legacy logging middleware
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
} else {
  app.use(morgan("combined"));
}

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

// Health check endpoint
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Server is running",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
    version: "1.0.0",
  });
});

// Quantum metrics endpoint
app.get("/api/quantum-metrics", (req, res) => {
  try {
    const summary = quantumAuditor.getSummary();
    const metrics = quantumAuditor.getMetrics();
    
    res.status(200).json({
      success: true,
      data: {
        summary,
        recentMetrics: metrics.slice(-50), // Last 50 requests
        totalMetrics: metrics.length
      }
    });
  } catch (error) {
    quantumAuditor.logError(error, req);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve quantum metrics",
      error: "METRICS_ERROR"
    });
  }
});

// Export quantum metrics endpoint
app.get("/api/quantum-export", (req, res) => {
  try {
    const exportPath = quantumAuditor.exportMetrics();
    res.status(200).json({
      success: true,
      message: "Quantum metrics exported successfully",
      exportPath,
      summary: quantumAuditor.getSummary()
    });
  } catch (error) {
    quantumAuditor.logError(error, req);
    res.status(500).json({
      success: false,
      message: "Failed to export quantum metrics",
      error: "EXPORT_ERROR"
    });
  }
});

// Simple API routes for testing
app.get("/api/test", (req, res) => {
  res.status(200).json({
    success: true,
    message: "API is working",
    timestamp: new Date().toISOString()
  });
});

app.post("/api/test", (req, res) => {
  res.status(200).json({
    success: true,
    message: "POST API is working",
    data: req.body,
    timestamp: new Date().toISOString()
  });
});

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
    quantumAuditor.logError(error, req);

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
  process.exit(0);
});

process.on("SIGINT", async () => {
  console.log("SIGINT received, shutting down gracefully");
  process.exit(0);
});

// Start server
const startServer = async () => {
  try {
    app.listen(PORT, () => {
      console.log(`🚀 Server is running on port ${PORT}`);
      console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
      console.log(`📊 Health check: http://localhost:${PORT}/health`);
      console.log(`🔐 API endpoints: http://localhost:${PORT}/api`);
      console.log(`📈 Quantum metrics: http://localhost:${PORT}/api/quantum-metrics`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
