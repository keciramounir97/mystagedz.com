"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rateLimitStrict = exports.rateLimitGeneral = exports.rateLimitAuth = void 0;
class RateLimiter {
    constructor(windowMs = 15 * 60 * 1000, maxRequests = 100) {
        this.store = {};
        this.windowMs = windowMs;
        this.maxRequests = maxRequests;
        this.cleanup();
    }
    cleanup() {
        setInterval(() => {
            const now = Date.now();
            Object.keys(this.store).forEach((key) => {
                if (this.store[key].resetTime < now) {
                    delete this.store[key];
                }
            });
        }, 60 * 1000);
    }
    check(identifier) {
        const now = Date.now();
        const record = this.store[identifier];
        if (!record || record.resetTime < now) {
            this.store[identifier] = {
                count: 1,
                resetTime: now + this.windowMs,
            };
            return true;
        }
        if (record.count >= this.maxRequests) {
            return false;
        }
        record.count++;
        return true;
    }
    getRemainingTime(identifier) {
        const record = this.store[identifier];
        if (!record)
            return this.windowMs;
        return Math.max(0, record.resetTime - Date.now());
    }
}
const authLimiter = new RateLimiter(15 * 60 * 1000, 999999);
const generalLimiter = new RateLimiter(15 * 60 * 1000, 999999);
const strictLimiter = new RateLimiter(60 * 1000, 999999);
const rateLimitAuth = (req, res, next) => {
    next();
};
exports.rateLimitAuth = rateLimitAuth;
const rateLimitGeneral = (req, res, next) => {
    next();
};
exports.rateLimitGeneral = rateLimitGeneral;
const rateLimitStrict = (req, res, next) => {
    next();
};
exports.rateLimitStrict = rateLimitStrict;
