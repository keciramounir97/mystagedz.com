import { Request, Response, NextFunction } from "express";

interface RateLimitStore {
  [key: string]: {
    count: number;
    resetTime: number;
  };
}

class RateLimiter {
  private store: RateLimitStore = {};
  private windowMs: number;
  private maxRequests: number;

  constructor(windowMs: number = 15 * 60 * 1000, maxRequests: number = 100) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.cleanup();
  }

  private cleanup(): void {
    setInterval(() => {
      const now = Date.now();
      Object.keys(this.store).forEach((key) => {
        if (this.store[key].resetTime < now) {
          delete this.store[key];
        }
      });
    }, 60 * 1000); // Clean up every minute
  }

  check(identifier: string): boolean {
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

  getRemainingTime(identifier: string): number {
    const record = this.store[identifier];
    if (!record) return this.windowMs;
    return Math.max(0, record.resetTime - Date.now());
  }
}

// Create rate limiters for different endpoints (DISABLED for development)
const authLimiter = new RateLimiter(15 * 60 * 1000, 999999); // Disabled - effectively unlimited
const generalLimiter = new RateLimiter(15 * 60 * 1000, 999999); // Disabled - effectively unlimited
const strictLimiter = new RateLimiter(60 * 1000, 999999); // Disabled - effectively unlimited

export const rateLimitAuth = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  // Rate limiting disabled - always allow
  next();
};

export const rateLimitGeneral = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  // Rate limiting disabled - always allow
  next();
};

export const rateLimitStrict = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  // Rate limiting disabled - always allow
  next();
};
