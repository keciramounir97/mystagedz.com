"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
var LogLevel;
(function (LogLevel) {
    LogLevel["ERROR"] = "ERROR";
    LogLevel["WARN"] = "WARN";
    LogLevel["INFO"] = "INFO";
    LogLevel["DEBUG"] = "DEBUG";
})(LogLevel || (LogLevel = {}));
class Logger {
    constructor(logLevel = LogLevel.INFO) {
        this.logLevel = logLevel;
        this.logFile = path_1.default.join(process.cwd(), 'logs', 'app.log');
        this.ensureLogDirectory();
    }
    ensureLogDirectory() {
        const logDir = path_1.default.dirname(this.logFile);
        if (!fs_1.default.existsSync(logDir)) {
            fs_1.default.mkdirSync(logDir, { recursive: true });
        }
    }
    shouldLog(level) {
        const levels = [LogLevel.DEBUG, LogLevel.INFO, LogLevel.WARN, LogLevel.ERROR];
        return levels.indexOf(level) >= levels.indexOf(this.logLevel);
    }
    formatMessage(level, message, meta) {
        const timestamp = new Date().toISOString();
        const metaStr = meta ? ` | ${JSON.stringify(meta)}` : '';
        return `[${timestamp}] [${level}] ${message}${metaStr}`;
    }
    writeLog(level, message, meta) {
        if (!this.shouldLog(level))
            return;
        const formattedMessage = this.formatMessage(level, message, meta);
        console.log(formattedMessage);
        try {
            fs_1.default.appendFileSync(this.logFile, formattedMessage + '\n');
        }
        catch (error) {
            console.error('Failed to write to log file:', error);
        }
    }
    error(message, meta) {
        this.writeLog(LogLevel.ERROR, message, meta);
    }
    warn(message, meta) {
        this.writeLog(LogLevel.WARN, message, meta);
    }
    info(message, meta) {
        this.writeLog(LogLevel.INFO, message, meta);
    }
    debug(message, meta) {
        this.writeLog(LogLevel.DEBUG, message, meta);
    }
    logRequest(req, res, next) {
        const startTime = Date.now();
        res.on('finish', () => {
            const duration = Date.now() - startTime;
            const logData = {
                method: req.method,
                url: req.url,
                status: res.statusCode,
                duration: `${duration}ms`,
                ip: req.ip,
                userAgent: req.get('user-agent')
            };
            if (res.statusCode >= 400) {
                this.error('Request failed', logData);
            }
            else if (res.statusCode >= 300) {
                this.warn('Request redirected', logData);
            }
            else {
                this.info('Request completed', logData);
            }
        });
        next();
    }
    logError(err, req, res, next) {
        const errorData = {
            message: err.message,
            stack: err.stack,
            url: req.url,
            method: req.method,
            ip: req.ip,
            userAgent: req.get('user-agent')
        };
        this.error('Unhandled error', errorData);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
        next(err);
    }
}
exports.logger = new Logger(process.env.LOG_LEVEL || LogLevel.INFO);
