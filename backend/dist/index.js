"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDatabaseConnected = exports.isEmailServiceInitialized = exports.emailService = void 0;
const express_1 = __importDefault(require("express"));
const path_1 = __importDefault(require("path"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const compression_1 = __importDefault(require("compression"));
const morgan_1 = __importDefault(require("morgan"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const dotenv_1 = __importDefault(require("dotenv"));
const database_1 = require("./utils/database");
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const admin_routes_1 = __importDefault(require("./routes/admin.routes"));
const workspace_routes_1 = __importDefault(require("./routes/workspace.routes"));
const seed_data_1 = __importDefault(require("./utils/seed-data"));
const email_service_1 = __importDefault(require("./services/email.service"));
dotenv_1.default.config();
const app = (0, express_1.default)();
const PORT = process.env.PORT || 5000;
let isDatabaseConnected = false;
exports.isDatabaseConnected = isDatabaseConnected;
const isProduction = process.env.NODE_ENV === "production";
const performanceEvents = [];
const securityEvents = [];
const errorReports = [];
const apiErrorMessages = {
    400: "Bad request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Route not found",
    500: "Internal server error",
};
app.set("trust proxy", 1);
app.use((0, helmet_1.default)({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'"],
            imgSrc: ["'self'", "data:", "https:"],
        },
    },
}));
const rawCorsOrigin = process.env.CORS_ORIGIN || "";
const allowedOrigins = (rawCorsOrigin ||
    "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
const isLocalDevOrigin = (origin) => /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
const isOriginAllowed = (origin) => {
    if (!rawCorsOrigin)
        return true;
    if (allowedOrigins.includes("*") ||
        allowedOrigins.includes(origin) ||
        isLocalDevOrigin(origin))
        return true;
    try {
        const url = new URL(origin);
        return allowedOrigins.some((allowedOrigin) => {
            if (!allowedOrigin.startsWith("*.") &&
                !allowedOrigin.startsWith("https://*.") &&
                !allowedOrigin.startsWith("http://*.")) {
                return false;
            }
            const allowedHost = allowedOrigin
                .replace(/^https?:\/\/\*\./, "")
                .replace(/^\*\./, "");
            return (url.hostname === allowedHost || url.hostname.endsWith(`.${allowedHost}`));
        });
    }
    catch {
        return false;
    }
};
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        if (!origin || isOriginAllowed(origin)) {
            callback(null, true);
        }
        else {
            console.warn(`CORS skipped for origin: ${origin}`);
            callback(null, false);
        }
    },
    credentials: process.env.CORS_CREDENTIALS === "true",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
    allowedHeaders: ["Content-Type", "Authorization", "X-API-Key"],
}));
app.use(express_1.default.json({ limit: "10mb" }));
app.use(express_1.default.urlencoded({ extended: true, limit: "10mb" }));
app.use((0, compression_1.default)());
app.use((req, res, next) => {
    if (req.path.startsWith("/uploads/")) {
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    }
    next();
});
app.use("/uploads", express_1.default.static(path_1.default.join(process.cwd(), "uploads")));
if (process.env.NODE_ENV === "development") {
    app.use((0, morgan_1.default)("dev"));
}
else {
    app.use((0, morgan_1.default)("combined"));
}
const limiter = (0, express_rate_limit_1.default)({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000"),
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
const respondWithApiError = (res, status, path) => {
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
        respondWithApiError(res, statusCode, req.originalUrl);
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
        const sent = await emailService.sendPasswordResetEmail(email, "Test User", testToken);
        if (sent) {
            res.json({
                success: true,
                message: "Test email sent successfully",
                email,
            });
        }
        else {
            res.status(500).json({
                success: false,
                message: "Failed to send test email",
            });
        }
    }
    catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Failed to send test email",
        });
    }
});
app.use("/api/auth", auth_routes_1.default);
app.use("/api/admin", admin_routes_1.default);
app.use("/api", workspace_routes_1.default);
app.get("/favicon.ico", (req, res) => {
    res.status(404).end();
});
app.use("*", (req, res) => {
    respondWithApiError(res, 404, req.originalUrl);
});
app.use((error, req, res, next) => {
    console.error("Unhandled error:", error);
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
});
process.on("SIGTERM", async () => {
    console.log("SIGTERM received, shutting down gracefully");
    await database_1.database.close();
    process.exit(0);
});
process.on("SIGINT", async () => {
    console.log("SIGINT received, shutting down gracefully");
    await database_1.database.close();
    process.exit(0);
});
const emailService = new email_service_1.default();
exports.emailService = emailService;
let isEmailServiceInitialized = false;
exports.isEmailServiceInitialized = isEmailServiceInitialized;
const startServer = async () => {
    try {
        try {
            await emailService.initialize();
            exports.isEmailServiceInitialized = isEmailServiceInitialized = true;
            console.log("✅ Email service initialized successfully");
        }
        catch (emailError) {
            console.warn("⚠️ Email service initialization failed:", emailError.message);
            console.warn("⚠️ Password reset emails will not be sent");
            exports.isEmailServiceInitialized = isEmailServiceInitialized = false;
        }
        try {
            await database_1.database.initialize();
            exports.isDatabaseConnected = isDatabaseConnected = true;
            console.log("✅ Database connected successfully");
            if (!isProduction || process.env.SEED_ON_STARTUP === "true") {
                await seed_data_1.default.seedAllAccounts();
            }
        }
        catch (dbError) {
            console.warn("⚠️ Database connection failed:", dbError.message);
            console.warn("⚠️ Server will start without database - some features may be limited");
            exports.isDatabaseConnected = isDatabaseConnected = false;
            if (isProduction) {
                console.error("Production startup aborted because the database is unavailable.");
                process.exit(1);
            }
        }
        app.listen(PORT, () => {
            console.log(`🚀 Server is running on port ${PORT}`);
            console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
            console.log(`📊 Health check: http://localhost:${PORT}/health`);
            console.log(`🔐 API endpoints: http://localhost:${PORT}/api`);
            console.log(`💾 Database: ${isDatabaseConnected ? "Connected" : "Not Connected"}`);
        });
    }
    catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
};
startServer();
