import { createLogger } from 'winston';
import { CacheService } from './cache.service';

export interface RateLimitConfig {
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Maximum requests per window
  keyGenerator?: (req: any) => string; // Custom key generator
  skipSuccessfulRequests?: boolean; // Skip counting successful requests
  skipFailedRequests?: boolean; // Skip counting failed requests
  message?: string; // Custom error message
  statusCode?: number; // Custom status code
  headers?: boolean; // Include rate limit headers
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetTime: number;
  retryAfter?: number;
  message?: string;
}

export interface RateLimitStats {
  totalRequests: number;
  blockedRequests: number;
  averageRequestsPerMinute: number;
  topIPs: Array<{ ip: string; requests: number }>;
  topEndpoints: Array<{ endpoint: string; requests: number }>;
}

export class RateLimitService {
  private cacheService: CacheService;
  private logger: createLogger.Logger;
  private configs: Map<string, RateLimitConfig> = new Map();
  private globalConfig: RateLimitConfig;

  constructor(cacheService: CacheService) {
    this.cacheService = cacheService;
    this.logger = createLogger({
      level: 'info',
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString()
      }
    });

    // Default global configuration
    this.globalConfig = {
      windowMs: 15 * 60 * 1000, // 15 minutes
      maxRequests: 100,
      keyGenerator: (req) => this.defaultKeyGenerator(req),
      skipSuccessfulRequests: false,
      skipFailedRequests: false,
      message: 'Too many requests, please try again later.',
      statusCode: 429,
      headers: true
    };
  }

  private defaultKeyGenerator(req: any): string {
    return req.ip || req.connection.remoteAddress || req.headers['x-forwarded-for'] || 'unknown';
  }

  // Configure rate limiting for a specific endpoint or pattern
  configure(pattern: string, config: RateLimitConfig): void {
    this.configs.set(pattern, {
      ...this.globalConfig,
      ...config
    });
    
    this.logger.info('Rate limit configured', { pattern, maxRequests: config.maxRequests, windowMs: config.windowMs });
  }

  // Get configuration for a specific endpoint
  private getConfig(req: any): RateLimitConfig {
    const path = req.path || req.url || '/';
    
    // Check for exact match
    if (this.configs.has(path)) {
      return this.configs.get(path)!;
    }

    // Check for pattern matches
    for (const [pattern, config] of this.configs) {
      if (this.matchesPattern(path, pattern)) {
        return config;
      }
    }

    // Return global config
    return this.globalConfig;
  }

  private matchesPattern(path: string, pattern: string): boolean {
    // Simple pattern matching - can be enhanced with regex
    if (pattern.includes('*')) {
      const regexPattern = pattern.replace(/\*/g, '.*');
      return new RegExp(`^${regexPattern}$`).test(path);
    }
    return path === pattern;
  }

  // Check if request should be rate limited
  async checkRateLimit(req: any): Promise<RateLimitResult> {
    const config = this.getConfig(req);
    const key = config.keyGenerator ? config.keyGenerator(req) : this.defaultKeyGenerator(req);
    const windowMs = config.windowMs;
    const maxRequests = config.maxRequests;

    // Get current request count
    const cacheKey = `rate-limit:${key}:${Math.floor(Date.now() / windowMs)}`;
    const currentCount = await this.cacheService.get<number>(cacheKey) || 0;

    // Increment request count
    const newCount = currentCount + 1;
    await this.cacheService.set(cacheKey, newCount, { ttl: Math.ceil(windowMs / 1000) });

    // Calculate remaining requests and reset time
    const remaining = Math.max(0, maxRequests - newCount);
    const resetTime = Date.now() + windowMs;
    const retryAfter = remaining === 0 ? Math.ceil(windowMs / 1000) : undefined;

    // Log request for statistics
    await this.logRequest(req, newCount <= maxRequests);

    if (newCount > maxRequests) {
      this.logger.warn('Rate limit exceeded', { key, count: newCount, limit: maxRequests });
      
      return {
        success: false,
        limit: maxRequests,
        remaining: 0,
        resetTime,
        retryAfter,
        message: config.message
      };
    }

    return {
      success: true,
      limit: maxRequests,
      remaining,
      resetTime
    };
  }

  // Middleware function
  middleware() {
    return async (req: any, res: any, next: any) => {
      try {
        const result = await this.checkRateLimit(req);

        // Add rate limit headers if enabled
        const config = this.getConfig(req);
        if (config.headers) {
          res.set({
            'X-RateLimit-Limit': result.limit,
            'X-RateLimit-Remaining': result.remaining,
            'X-RateLimit-Reset': new Date(result.resetTime).toISOString()
          });
        }

        if (!result.success) {
          return res.status(config.statusCode || 429).json({
            error: result.message || 'Too many requests',
            retryAfter: result.retryAfter
          });
        }

        next();
      } catch (error) {
        this.logger.error('Rate limit middleware error:', error);
        next();
      }
    };
  }

  // Advanced rate limiting with sliding window
  async checkSlidingWindowRateLimit(req: any, config: RateLimitConfig): Promise<RateLimitResult> {
    const key = config.keyGenerator ? config.keyGenerator(req) : this.defaultKeyGenerator(req);
    const windowMs = config.windowMs;
    const maxRequests = config.maxRequests;
    const now = Date.now();

    // Get all request timestamps in the current window
    const cacheKey = `sliding-rate-limit:${key}`;
    const timestamps = await this.cacheService.get<number[]>(cacheKey) || [];

    // Filter timestamps within the window
    const validTimestamps = timestamps.filter(timestamp => timestamp > now - windowMs);

    // Check if limit exceeded
    if (validTimestamps.length >= maxRequests) {
      const oldestTimestamp = validTimestamps[0];
      const retryAfter = Math.ceil((oldestTimestamp + windowMs - now) / 1000);

      return {
        success: false,
        limit: maxRequests,
        remaining: 0,
        resetTime: oldestTimestamp + windowMs,
        retryAfter,
        message: config.message
      };
    }

    // Add current timestamp
    validTimestamps.push(now);
    await this.cacheService.set(cacheKey, validTimestamps, { ttl: Math.ceil(windowMs / 1000) });

    return {
      success: true,
      limit: maxRequests,
      remaining: maxRequests - validTimestamps.length,
      resetTime: now + windowMs
    };
  }

  // Rate limiting with user tiers
  async checkTieredRateLimit(req: any, userTier: 'basic' | 'premium' | 'enterprise'): Promise<RateLimitResult> {
    const tierConfigs = {
      basic: { maxRequests: 100, windowMs: 15 * 60 * 1000 },
      premium: { maxRequests: 500, windowMs: 15 * 60 * 1000 },
      enterprise: { maxRequests: 2000, windowMs: 15 * 60 * 1000 }
    };

    const config = tierConfigs[userTier] || tierConfigs.basic;
    const key = `${this.defaultKeyGenerator(req)}:${userTier}`;

    return this.checkRateLimitWithConfig(req, { ...this.globalConfig, ...config, keyGenerator: () => key });
  }

  // Rate limiting with burst capacity
  async checkBurstRateLimit(req: any, config: {
    maxRequests: number;
    burstCapacity: number;
    windowMs: number;
  }): Promise<RateLimitResult> {
    const key = this.defaultKeyGenerator(req);
    const now = Date.now();

    // Get current tokens
    const tokensKey = `burst-rate-limit:${key}`;
    const lastRefillKey = `burst-rate-limit-refill:${key}`;

    const [tokens, lastRefill] = await Promise.all([
      this.cacheService.get<number>(tokensKey) || config.burstCapacity,
      this.cacheService.get<number>(lastRefillKey) || now
    ]);

    // Refill tokens based on time elapsed
    const timeSinceLastRefill = now - lastRefill;
    const tokensToRefill = Math.floor((timeSinceLastRefill / config.windowMs) * config.maxRequests);
    const newTokens = Math.min(config.burstCapacity, tokens + tokensToRefill);

    // Check if request can be processed
    if (newTokens < 1) {
      const retryAfter = Math.ceil(config.windowMs / 1000);

      return {
        success: false,
        limit: config.maxRequests,
        remaining: 0,
        resetTime: now + config.windowMs,
        retryAfter,
        message: 'Burst capacity exceeded'
      };
    }

    // Consume one token
    const remainingTokens = newTokens - 1;
    await this.cacheService.set(tokensKey, remainingTokens, { ttl: Math.ceil(config.windowMs / 1000) });
    await this.cacheService.set(lastRefillKey, now, { ttl: Math.ceil(config.windowMs / 1000) });

    return {
      success: true,
      limit: config.maxRequests,
      remaining: remainingTokens,
      resetTime: now + config.windowMs
    };
  }

  // Get rate limit statistics
  async getStats(timeWindow: number = 60 * 60 * 1000): Promise<RateLimitStats> {
    const now = Date.now();
    const windowStart = now - timeWindow;

    // Get all rate limit keys
    const pattern = 'rate-limit:*';
    const keys = await this.cacheService.getKeysByPattern(pattern);

    let totalRequests = 0;
    let blockedRequests = 0;
    const ipCounts = new Map<string, number>();
    const endpointCounts = new Map<string, number>();

    for (const key of keys) {
      const count = await this.cacheService.get<number>(key) || 0;
      totalRequests += count;

      // Parse key to extract IP and endpoint
      const keyParts = key.split(':');
      if (keyParts.length >= 3) {
        const ip = keyParts[1];
        const window = parseInt(keyParts[2]);
        
        // Count blocked requests (those exceeding limits)
        const config = this.globalConfig;
        if (count > config.maxRequests) {
          blockedRequests += count;
        }

        ipCounts.set(ip, (ipCounts.get(ip) || 0) + count);
      }
    }

    // Calculate average requests per minute
    const averageRequestsPerMinute = totalRequests / (timeWindow / (60 * 1000));

    // Get top IPs and endpoints
    const topIPs = Array.from(ipCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([ip, requests]) => ({ ip, requests }));

    const topEndpoints = Array.from(endpointCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([endpoint, requests]) => ({ endpoint, requests }));

    return {
      totalRequests,
      blockedRequests,
      averageRequestsPerMinute,
      topIPs,
      topEndpoints
    };
  }

  // Reset rate limit for a specific key
  async resetKey(key: string): Promise<void> {
    const pattern = `rate-limit:${key}:*`;
    await this.cacheService.invalidateByPattern(pattern);
    this.logger.info('Rate limit reset', { key });
  }

  // Reset all rate limits
  async resetAll(): Promise<void> {
    const pattern = 'rate-limit:*';
    await this.cacheService.invalidateByPattern(pattern);
    this.logger.info('All rate limits reset');
  }

  // Whitelist IP from rate limiting
  async whitelistIP(ip: string, duration?: number): Promise<void> {
    const key = `whitelist:${ip}`;
    if (duration) {
      await this.cacheService.set(key, true, { ttl: duration });
    } else {
      await this.cacheService.set(key, true);
    }
    this.logger.info('IP whitelisted', { ip, duration });
  }

  // Blacklist IP from rate limiting
  async blacklistIP(ip: string, duration?: number): Promise<void> {
    const key = `blacklist:${ip}`;
    if (duration) {
      await this.cacheService.set(key, true, { ttl: duration });
    } else {
      await this.cacheService.set(key, true);
    }
    this.logger.info('IP blacklisted', { ip, duration });
  }

  // Check if IP is whitelisted or blacklisted
  async isIPAllowed(ip: string): Promise<{ allowed: boolean; reason?: string }> {
    const [isBlacklisted, isWhitelisted] = await Promise.all([
      this.cacheService.get<boolean>(`blacklist:${ip}`),
      this.cacheService.get<boolean>(`whitelist:${ip}`)
    ]);

    if (isBlacklisted) {
      return { allowed: false, reason: 'IP is blacklisted' };
    }

    if (isWhitelisted) {
      return { allowed: true };
    }

    return { allowed: true };
  }

  // Adaptive rate limiting based on server load
  async checkAdaptiveRateLimit(req: any): Promise<RateLimitResult> {
    const baseConfig = this.getConfig(req);
    
    // Get current server load (this would typically come from monitoring)
    const serverLoad = await this.getServerLoad();
    
    // Adjust limits based on load
    let adjustedConfig = { ...baseConfig };
    
    if (serverLoad > 0.8) {
      // High load - reduce limits
      adjustedConfig.maxRequests = Math.floor(baseConfig.maxRequests * 0.5);
    } else if (serverLoad > 0.6) {
      // Medium load - slightly reduce limits
      adjustedConfig.maxRequests = Math.floor(baseConfig.maxRequests * 0.75);
    } else if (serverLoad < 0.3) {
      // Low load - increase limits
      adjustedConfig.maxRequests = Math.floor(baseConfig.maxRequests * 1.5);
    }

    return this.checkRateLimitWithConfig(req, adjustedConfig);
  }

  // Helper methods
  private async checkRateLimitWithConfig(req: any, config: RateLimitConfig): Promise<RateLimitResult> {
    const key = config.keyGenerator ? config.keyGenerator(req) : this.defaultKeyGenerator(req);
    const windowMs = config.windowMs;
    const maxRequests = config.maxRequests;

    const cacheKey = `rate-limit:${key}:${Math.floor(Date.now() / windowMs)}`;
    const currentCount = await this.cacheService.get<number>(cacheKey) || 0;
    const newCount = currentCount + 1;

    await this.cacheService.set(cacheKey, newCount, { ttl: Math.ceil(windowMs / 1000) });

    const remaining = Math.max(0, maxRequests - newCount);
    const resetTime = Date.now() + windowMs;
    const retryAfter = remaining === 0 ? Math.ceil(windowMs / 1000) : undefined;

    if (newCount > maxRequests) {
      return {
        success: false,
        limit: maxRequests,
        remaining: 0,
        resetTime,
        retryAfter,
        message: config.message
      };
    }

    return {
      success: true,
      limit: maxRequests,
      remaining,
      resetTime
    };
  }

  private async getServerLoad(): Promise<number> {
    // In production, this would get actual server metrics from monitoring tools
    // For now, return 0 to allow real data input
    return 0;
  }

  private async logRequest(req: any, success: boolean): Promise<void> {
    const key = this.defaultKeyGenerator(req);
    const logKey = `rate-limit-logs:${key}:${new Date().toISOString().slice(0, 10)}`;
    
    const logs = await this.cacheService.get<any[]>(logKey) || [];
    logs.push({
      timestamp: Date.now(),
      path: req.path,
      method: req.method,
      success,
      userAgent: req.headers['user-agent']
    });

    // Keep only last 1000 logs per key per day
    if (logs.length > 1000) {
      logs.splice(0, logs.length - 1000);
    }

    await this.cacheService.set(logKey, logs, { ttl: 24 * 60 * 60 }); // 24 hours
  }

  // Get request logs for an IP
  async getRequestLogs(ip: string, days: number = 7): Promise<any[]> {
    const logs: any[] = [];
    const now = new Date();

    for (let i = 0; i < days; i++) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dateStr = date.toISOString().slice(0, 10);
      const logKey = `rate-limit-logs:${ip}:${dateStr}`;
      
      const dayLogs = await this.cacheService.get<any[]>(logKey) || [];
      logs.push(...dayLogs);
    }

    return logs.sort((a, b) => b.timestamp - a.timestamp);
  }

  // Health check
  async healthCheck(): Promise<{
    healthy: boolean;
    activeConfigs: number;
    totalRequests: number;
    cacheHealth: boolean;
  }> {
    try {
      const stats = await this.getStats(5 * 60 * 1000); // Last 5 minutes
      const cacheHealth = await this.cacheService.healthCheck();
      
      return {
        healthy: cacheHealth.healthy,
        activeConfigs: this.configs.size,
        totalRequests: stats.totalRequests,
        cacheHealth: cacheHealth.healthy
      };
    } catch (error) {
      this.logger.error('Rate limit health check failed:', error);
      return {
        healthy: false,
        activeConfigs: 0,
        totalRequests: 0,
        cacheHealth: false
      };
    }
  }
}

export default RateLimitService;
