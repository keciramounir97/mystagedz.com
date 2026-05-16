import { createLogger } from 'winston';
import Redis from 'ioredis';

interface CacheOptions {
  ttl?: number; // Time to live in seconds
  prefix?: string;
  tags?: string[];
}

interface CacheStats {
  hits: number;
  misses: number;
  sets: number;
  deletes: number;
  evictions: number;
  memoryUsage: number;
  keyCount: number;
}

export class CacheService {
  private redis: Redis;
  private logger: createLogger.Logger;
  private defaultTTL: number;
  private keyPrefix: string;
  private stats: CacheStats;

  constructor(redisConfig: any, defaultTTL: number = 3600, keyPrefix: string = 'stagehub:') {
    this.redis = new Redis(redisConfig);
    this.logger = createLogger({
      level: 'info',
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString()
      }
    });
    this.defaultTTL = defaultTTL;
    this.keyPrefix = keyPrefix;
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      evictions: 0,
      memoryUsage: 0,
      keyCount: 0
    };

    this.setupRedisEvents();
  }

  private setupRedisEvents(): void {
    this.redis.on('connect', () => {
      this.logger.info('Redis connected');
    });

    this.redis.on('error', (error) => {
      this.logger.error('Redis error:', error);
    });

    this.redis.on('close', () => {
      this.logger.warn('Redis connection closed');
    });
  }

  private getKey(key: string): string {
    return `${this.keyPrefix}${key}`;
  }

  private async updateStats(): Promise<void> {
    try {
      const info = await this.redis.info('memory');
      const keyCount = await this.redis.dbsize();
      
      // Parse memory usage from Redis info
      const memoryMatch = info.match(/used_memory:(\d+)/);
      const memoryUsage = memoryMatch ? parseInt(memoryMatch[1]) : 0;
      
      this.stats.memoryUsage = memoryUsage;
      this.stats.keyCount = keyCount;
    } catch (error) {
      this.logger.error('Failed to update cache stats:', error);
    }
  }

  // Basic cache operations
  async get<T>(key: string): Promise<T | null> {
    try {
      const fullKey = this.getKey(key);
      const value = await this.redis.get(fullKey);
      
      if (value === null) {
        this.stats.misses++;
        return null;
      }

      this.stats.hits++;
      return JSON.parse(value) as T;
    } catch (error) {
      this.logger.error('Cache get error:', error);
      this.stats.misses++;
      return null;
    }
  }

  async set<T>(key: string, value: T, options: CacheOptions = {}): Promise<void> {
    try {
      const fullKey = this.getKey(key);
      const serializedValue = JSON.stringify(value);
      const ttl = options.ttl || this.defaultTTL;
      
      if (ttl > 0) {
        await this.redis.setex(fullKey, ttl, serializedValue);
      } else {
        await this.redis.set(fullKey, serializedValue);
      }

      this.stats.sets++;

      // Add tags if provided
      if (options.tags && options.tags.length > 0) {
        await this.addTagsToKey(fullKey, options.tags);
      }
    } catch (error) {
      this.logger.error('Cache set error:', error);
      throw error;
    }
  }

  async del(key: string): Promise<boolean> {
    try {
      const fullKey = this.getKey(key);
      const result = await this.redis.del(fullKey);
      
      if (result > 0) {
        this.stats.deletes++;
        return true;
      }
      
      return false;
    } catch (error) {
      this.logger.error('Cache delete error:', error);
      return false;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const fullKey = this.getKey(key);
      const result = await this.redis.exists(fullKey);
      return result === 1;
    } catch (error) {
      this.logger.error('Cache exists error:', error);
      return false;
    }
  }

  async expire(key: string, ttl: number): Promise<boolean> {
    try {
      const fullKey = this.getKey(key);
      const result = await this.redis.expire(fullKey, ttl);
      return result === 1;
    } catch (error) {
      this.logger.error('Cache expire error:', error);
      return false;
    }
  }

  async ttl(key: string): Promise<number> {
    try {
      const fullKey = this.getKey(key);
      return await this.redis.ttl(fullKey);
    } catch (error) {
      this.logger.error('Cache TTL error:', error);
      return -1;
    }
  }

  // Advanced cache operations
  async mget<T>(keys: string[]): Promise<(T | null)[]> {
    try {
      const fullKeys = keys.map(key => this.getKey(key));
      const values = await this.redis.mget(fullKeys);
      
      return values.map(value => {
        if (value === null) {
          this.stats.misses++;
          return null;
        }
        this.stats.hits++;
        return JSON.parse(value) as T;
      });
    } catch (error) {
      this.logger.error('Cache mget error:', error);
      return keys.map(() => null);
    }
  }

  async mset<T>(items: Array<{ key: string; value: T; ttl?: number }>): Promise<void> {
    try {
      const pipeline = this.redis.pipeline();
      
      for (const item of items) {
        const fullKey = this.getKey(item.key);
        const serializedValue = JSON.stringify(item.value);
        const ttl = item.ttl || this.defaultTTL;
        
        if (ttl > 0) {
          pipeline.setex(fullKey, ttl, serializedValue);
        } else {
          pipeline.set(fullKey, serializedValue);
        }
      }
      
      await pipeline.exec();
      this.stats.sets += items.length;
    } catch (error) {
      this.logger.error('Cache mset error:', error);
      throw error;
    }
  }

  async increment(key: string, amount: number = 1): Promise<number> {
    try {
      const fullKey = this.getKey(key);
      const result = await this.redis.incrby(fullKey, amount);
      this.stats.sets++;
      return result;
    } catch (error) {
      this.logger.error('Cache increment error:', error);
      throw error;
    }
  }

  async decrement(key: string, amount: number = 1): Promise<number> {
    try {
      const fullKey = this.getKey(key);
      const result = await this.redis.decrby(fullKey, amount);
      this.stats.sets++;
      return result;
    } catch (error) {
      this.logger.error('Cache decrement error:', error);
      throw error;
    }
  }

  // Tag-based cache operations
  private async addTagsToKey(key: string, tags: string[]): Promise<void> {
    try {
      const pipeline = this.redis.pipeline();
      
      for (const tag of tags) {
        const tagKey = this.getKey(`tag:${tag}`);
        pipeline.sadd(tagKey, key);
        pipeline.expire(tagKey, this.defaultTTL * 24); // Tags live longer
      }
      
      await pipeline.exec();
    } catch (error) {
      this.logger.error('Add tags error:', error);
    }
  }

  async invalidateByTag(tag: string): Promise<number> {
    try {
      const tagKey = this.getKey(`tag:${tag}`);
      const keys = await this.redis.smembers(tagKey);
      
      if (keys.length === 0) {
        return 0;
      }
      
      const pipeline = this.redis.pipeline();
      for (const key of keys) {
        pipeline.del(key);
      }
      pipeline.del(tagKey);
      
      const results = await pipeline.exec();
      const deletedCount = results?.slice(0, -1).filter(([err]) => !err).length || 0;
      
      this.stats.deletes += deletedCount;
      return deletedCount;
    } catch (error) {
      this.logger.error('Invalidate by tag error:', error);
      return 0;
    }
  }

  async getKeysByPattern(pattern: string): Promise<string[]> {
    try {
      const fullPattern = this.getKey(pattern);
      const keys = await this.redis.keys(fullPattern);
      return keys.map(key => key.replace(this.keyPrefix, ''));
    } catch (error) {
      this.logger.error('Get keys by pattern error:', error);
      return [];
    }
  }

  async invalidateByPattern(pattern: string): Promise<number> {
    try {
      const keys = await this.getKeysByPattern(pattern);
      
      if (keys.length === 0) {
        return 0;
      }
      
      const fullKeys = keys.map(key => this.getKey(key));
      const pipeline = this.redis.pipeline();
      
      for (const fullKey of fullKeys) {
        pipeline.del(fullKey);
      }
      
      const results = await pipeline.exec();
      const deletedCount = results?.filter(([err]) => !err).length || 0;
      
      this.stats.deletes += deletedCount;
      return deletedCount;
    } catch (error) {
      this.logger.error('Invalidate by pattern error:', error);
      return 0;
    }
  }

  // Cache warming and preloading
  async warmCache<T>(items: Array<{ key: string; value: T; ttl?: number }>): Promise<void> {
    try {
      await this.mset(items);
      this.logger.info(`Cache warmed with ${items.length} items`);
    } catch (error) {
      this.logger.error('Cache warming error:', error);
      throw error;
    }
  }

  async preloadCache<T>(key: string, loader: () => Promise<T>, options: CacheOptions = {}): Promise<T> {
    // Try to get from cache first
    let value = await this.get<T>(key);
    
    if (value === null) {
      // Load the value
      value = await loader();
      
      // Store in cache
      await this.set(key, value, options);
    }
    
    return value;
  }

  // Cache statistics and monitoring
  async getStats(): Promise<CacheStats> {
    await this.updateStats();
    return { ...this.stats };
  }

  async resetStats(): Promise<void> {
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      evictions: 0,
      memoryUsage: 0,
      keyCount: 0
    };
  }

  getHitRate(): number {
    const total = this.stats.hits + this.stats.misses;
    return total > 0 ? this.stats.hits / total : 0;
  }

  // Cache health check
  async healthCheck(): Promise<{ healthy: boolean; latency: number; error?: string }> {
    try {
      const start = Date.now();
      await this.redis.ping();
      const latency = Date.now() - start;
      
      return { healthy: true, latency };
    } catch (error) {
      return {
        healthy: false,
        latency: -1,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  // Cache cleanup and maintenance
  async cleanup(): Promise<number> {
    try {
      // Remove expired keys (Redis does this automatically, but we can force cleanup)
      const keys = await this.getKeysByPattern('*');
      let cleanedCount = 0;
      
      for (const key of keys) {
        const ttl = await this.ttl(key);
        if (ttl === -1) {
          // Key has no expiration, consider if it should be cleaned up
          continue;
        } else if (ttl === -2) {
          // Key doesn't exist
          continue;
        }
      }
      
      this.logger.info(`Cache cleanup completed, ${cleanedCount} keys processed`);
      return cleanedCount;
    } catch (error) {
      this.logger.error('Cache cleanup error:', error);
      return 0;
    }
  }

  // Cache backup and restore
  async backup(): Promise<Record<string, any>> {
    try {
      const keys = await this.getKeysByPattern('*');
      const backup: Record<string, any> = {};
      
      for (const key of keys) {
        const value = await this.get(key);
        const ttl = await this.ttl(key);
        
        if (value !== null) {
          backup[key] = {
            value,
            ttl: ttl > 0 ? ttl : undefined
          };
        }
      }
      
      this.logger.info(`Cache backup created with ${Object.keys(backup).length} keys`);
      return backup;
    } catch (error) {
      this.logger.error('Cache backup error:', error);
      throw error;
    }
  }

  async restore(backup: Record<string, any>): Promise<number> {
    try {
      const items = Object.entries(backup).map(([key, data]) => ({
        key,
        value: data.value,
        ttl: data.ttl
      }));
      
      await this.mset(items);
      this.logger.info(`Cache restored with ${items.length} keys`);
      return items.length;
    } catch (error) {
      this.logger.error('Cache restore error:', error);
      throw error;
    }
  }

  // Connection management
  async disconnect(): Promise<void> {
    try {
      await this.redis.quit();
      this.logger.info('Redis disconnected');
    } catch (error) {
      this.logger.error('Redis disconnect error:', error);
    }
  }

  async flushAll(): Promise<void> {
    try {
      await this.redis.flushdb();
      this.logger.info('Cache flushed');
    } catch (error) {
      this.logger.error('Cache flush error:', error);
      throw error;
    }
  }
}

export default CacheService;
