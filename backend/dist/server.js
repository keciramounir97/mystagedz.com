"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.io = exports.isDatabaseConnected = void 0;
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const socket_io_1 = require("socket.io");
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const compression_1 = __importDefault(require("compression"));
const morgan_1 = __importDefault(require("morgan"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const dotenv_1 = __importDefault(require("dotenv"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const database_1 = require("./utils/database");
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const admin_routes_1 = __importDefault(require("./routes/admin.routes"));
const workspace_routes_1 = __importDefault(require("./routes/workspace.routes"));
const seed_data_1 = __importDefault(require("./utils/seed-data"));
const rateLimit_middleware_1 = require("./middleware/rateLimit.middleware");
const logger_1 = require("./utils/logger");
dotenv_1.default.config();
const app = (0, express_1.default)();
const httpServer = http_1.default.createServer(app);
const PORT = process.env.PORT || 5000;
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
const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        }
        else {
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
}));
app.use(express_1.default.json({ limit: "10mb" }));
app.use(express_1.default.urlencoded({ extended: true, limit: "10mb" }));
app.use((0, compression_1.default)());
if (process.env.NODE_ENV === "development") {
    app.use((0, morgan_1.default)("dev"));
}
else {
    app.use((0, morgan_1.default)("combined"));
}
app.use(logger_1.logger.logRequest.bind(logger_1.logger));
const limiter = (0, express_rate_limit_1.default)({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000"),
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "100"),
    message: {
        success: false,
        message: "Too many requests from this IP, please try again later.",
        error: "RATE_LIMIT_EXCEEDED",
    },
    standardHeaders: true,
    legacyHeaders: false,
});
app.use("/api/", limiter);
app.get("/health", async (req, res) => {
    let dbStatus = "disconnected";
    try {
        await database_1.database.query("SELECT 1");
        dbStatus = "connected";
    }
    catch (error) {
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
app.get("/api/health", async (req, res) => {
    let dbStatus = "disconnected";
    try {
        await database_1.database.query("SELECT 1");
        dbStatus = "connected";
    }
    catch (error) {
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
app.use("/api/auth", rateLimit_middleware_1.rateLimitAuth, auth_routes_1.default);
app.use("/api/admin", rateLimit_middleware_1.rateLimitGeneral, admin_routes_1.default);
app.use("/api", rateLimit_middleware_1.rateLimitGeneral, workspace_routes_1.default);
app.get("/favicon.ico", (req, res) => {
    res.status(204).end();
});
app.use("/uploads", express_1.default.static("uploads", {
    maxAge: "1d",
    etag: true,
    lastModified: true,
}));
app.use("*", (req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found",
        error: "ROUTE_NOT_FOUND",
        path: req.originalUrl,
    });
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
let isDatabaseConnected = false;
exports.isDatabaseConnected = isDatabaseConnected;
const startServer = async () => {
    try {
        try {
            await database_1.database.initialize();
            exports.isDatabaseConnected = isDatabaseConnected = true;
            console.log("✅ Database connected successfully");
            await seed_data_1.default.seedAllAccounts();
        }
        catch (dbError) {
            console.warn("⚠️ Database connection failed:", dbError.message);
            console.warn("⚠️ Server will start without database - some features may be limited");
            exports.isDatabaseConnected = isDatabaseConnected = false;
        }
        httpServer.listen(PORT, () => {
            console.log(`🚀 Server is running on port ${PORT}`);
            console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
            console.log(`📊 Health check: http://localhost:${PORT}/health`);
            console.log(`🔐 API endpoints: http://localhost:${PORT}/api`);
            console.log(`🔌 WebSocket: ws://localhost:${PORT}`);
            console.log(`💾 Database: ${isDatabaseConnected ? "Connected" : "Not Connected"}`);
            if (process.env.NODE_ENV === "production" && isDatabaseConnected) {
                console.log("\n👤 MyStageDz Admin Credentials:");
                console.log("   Email: adminrh@mystagedz.com");
                console.log("   Password: admin2025$");
            }
        });
    }
    catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
};
const io = new socket_io_1.Server(httpServer, {
    cors: {
        origin: allowedOrigins,
        credentials: true,
    },
    pingInterval: 25000,
    pingTimeout: 20000,
});
exports.io = io;
io.use((socket, next) => {
    const token = socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace("Bearer ", "");
    if (!token)
        return next(new Error("Authentication required"));
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET || "default-secret-change-me");
        socket.user = decoded;
        next();
    }
    catch {
        next(new Error("Invalid token"));
    }
});
io.on("connection", (socket) => {
    const user = socket.user;
    if (!user)
        return;
    socket.join(`user-${user.userId}`);
    socket.join(`role-${user.role}`);
    socket.join(`chat-student-${user.userId}`);
    console.log(`🔌 Socket connected: user=${user.userId} role=${user.role} sid=${socket.id}`);
    socket.on("join-chat", (channel) => {
        socket.join(channel);
    });
    socket.on("disconnect", () => {
        console.log(`🔌 Socket disconnected: user=${user.userId}`);
    });
});
startServer();
