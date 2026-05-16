import { Pool, PoolConfig, createPool } from 'mysql2/promise';
import { createClient, RedisClientType } from 'redis';
import { createLogger } from 'winston';

interface DatabaseConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectionLimit?: number;
  acquireTimeout?: number;
  timeout?: number;
  reconnect?: boolean;
  charset?: string;
}

interface CacheConfig {
  host: string;
  port: number;
  password?: string;
  db?: number;
  keyPrefix?: string;
  ttl?: number;
}

interface QueryOptions {
  cache?: boolean;
  cacheKey?: string;
  cacheTTL?: number;
  retries?: number;
  timeout?: number;
}

export class DatabaseService {
  private pool: Pool;
  private redisClient: RedisClientType;
  private logger: createLogger.Logger;
  private config: DatabaseConfig;
  private cacheConfig: CacheConfig;
  private isConnected: boolean = false;

  constructor(dbConfig: DatabaseConfig, cacheConfig: CacheConfig) {
    this.config = dbConfig;
    this.cacheConfig = cacheConfig;
    this.logger = createLogger({
      level: 'info',
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString()
      }
    });
  }

  async initialize(): Promise<void> {
    try {
      // Initialize MySQL connection pool
      const poolConfig: PoolConfig = {
        host: this.config.host,
        port: this.config.port,
        user: this.config.user,
        password: this.config.password,
        database: this.config.database,
        connectionLimit: this.config.connectionLimit || 10,
        acquireTimeout: this.config.acquireTimeout || 60000,
        timeout: this.config.timeout || 60000,
        reconnect: this.config.reconnect !== false,
        charset: this.config.charset || 'utf8mb4',
        multipleStatements: true,
        namedPlaceholders: true
      };

      this.pool = createPool(poolConfig);
      
      // Test connection
      const connection = await this.pool.getConnection();
      await connection.ping();
      await connection.release();
      
      this.logger.info('Database connection pool initialized successfully');

      // Initialize Redis client
      this.redisClient = createClient({
        url: `redis://${this.cacheConfig.host}:${this.cacheConfig.port}`,
        password: this.cacheConfig.password,
        database: this.cacheConfig.db || 0
      });

      this.redisClient.on('error', (err) => {
        this.logger.error('Redis client error:', err);
      });

      this.redisClient.on('connect', () => {
        this.logger.info('Redis client connected');
      });

      await this.redisClient.connect();
      
      this.isConnected = true;
      this.logger.info('Database service initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize database service:', error);
      throw error;
    }
  }

  async close(): Promise<void> {
    try {
      if (this.pool) {
        await this.pool.end();
        this.logger.info('Database connection pool closed');
      }
      
      if (this.redisClient) {
        await this.redisClient.quit();
        this.logger.info('Redis client closed');
      }
      
      this.isConnected = false;
    } catch (error) {
      this.logger.error('Error closing database service:', error);
      throw error;
    }
  }

  private getCacheKey(key: string): string {
    const prefix = this.cacheConfig.keyPrefix || 'stagehub:';
    return `${prefix}${key}`;
  }

  private async getFromCache<T>(key: string): Promise<T | null> {
    if (!this.redisClient) return null;
    
    try {
      const cached = await this.redisClient.get(this.getCacheKey(key));
      return cached ? JSON.parse(cached) : null;
    } catch (error) {
      this.logger.error('Cache get error:', error);
      return null;
    }
  }

  private async setCache<T>(key: string, value: T, ttl?: number): Promise<void> {
    if (!this.redisClient) return;
    
    try {
      const cacheTTL = ttl || this.cacheConfig.ttl || 300; // 5 minutes default
      await this.redisClient.setEx(
        this.getCacheKey(key),
        cacheTTL,
        JSON.stringify(value)
      );
    } catch (error) {
      this.logger.error('Cache set error:', error);
    }
  }

  private async invalidateCache(key: string): Promise<void> {
    if (!this.redisClient) return;
    
    try {
      await this.redisClient.del(this.getCacheKey(key));
    } catch (error) {
      this.logger.error('Cache invalidate error:', error);
    }
  }

  async query<T = any>(
    sql: string,
    params: any[] = [],
    options: QueryOptions = {}
  ): Promise<T[]> {
    if (!this.isConnected) {
      throw new Error('Database service not initialized');
    }

    const {
      cache = false,
      cacheKey,
      cacheTTL,
      retries = 2,
      timeout = 30000
    } = options;

    // Check cache first
    if (cache) {
      const key = cacheKey || this.generateCacheKey(sql, params);
      const cached = await this.getFromCache<T[]>(key);
      if (cached) {
        this.logger.debug('Cache hit for query:', key);
        return cached;
      }
    }

    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const connection = await this.pool.getConnection();
        
        // Set query timeout
        const queryPromise = connection.query(sql, params);
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Query timeout')), timeout);
        });
        
        const [rows] = await Promise.race([queryPromise, timeoutPromise]);
        await connection.release();
        
        const result = rows as T[];
        
        // Cache the result
        if (cache) {
          const key = cacheKey || this.generateCacheKey(sql, params);
          await this.setCache(key, result, cacheTTL);
        }
        
        this.logger.debug('Query executed successfully', {
          sql: sql.substring(0, 100),
          paramsCount: params.length,
          rowCount: result.length
        });
        
        return result;
      } catch (error) {
        lastError = error as Error;
        this.logger.error(`Query attempt ${attempt + 1} failed:`, error);
        
        if (attempt < retries) {
          // Wait before retry
          await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
    }
    
    throw lastError || new Error('Query failed after all retries');
  }

  async queryOne<T = any>(
    sql: string,
    params: any[] = [],
    options: QueryOptions = {}
  ): Promise<T | null> {
    const results = await this.query<T>(sql, params, options);
    return results.length > 0 ? results[0] : null;
  }

  async execute(
    sql: string,
    params: any[] = [],
    options: QueryOptions = {}
  ): Promise<{ affectedRows: number; insertId?: number }> {
    if (!this.isConnected) {
      throw new Error('Database service not initialized');
    }

    const { retries = 2, timeout = 30000 } = options;
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const connection = await this.pool.getConnection();
        
        const executePromise = connection.execute(sql, params);
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Execute timeout')), timeout);
        });
        
        const [result] = await Promise.race([executePromise, timeoutPromise]);
        await connection.release();
        
        // Invalidate related cache
        if (sql.toLowerCase().includes('insert') || 
            sql.toLowerCase().includes('update') || 
            sql.toLowerCase().includes('delete')) {
          await this.invalidateRelatedCache(sql);
        }
        
        this.logger.debug('Execute query successful', {
          sql: sql.substring(0, 100),
          paramsCount: params.length,
          affectedRows: (result as any).affectedRows
        });
        
        return {
          affectedRows: (result as any).affectedRows,
          insertId: (result as any).insertId
        };
      } catch (error) {
        lastError = error as Error;
        this.logger.error(`Execute attempt ${attempt + 1} failed:`, error);
        
        if (attempt < retries) {
          await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
    }
    
    throw lastError || new Error('Execute failed after all retries');
  }

  async transaction<T>(
    callback: (connection: Pool) => Promise<T>
  ): Promise<T> {
    if (!this.isConnected) {
      throw new Error('Database service not initialized');
    }

    const connection = await this.pool.getConnection();
    
    try {
      await connection.beginTransaction();
      const result = await callback(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      await connection.release();
    }
  }

  private generateCacheKey(sql: string, params: any[]): string {
    const hash = require('crypto')
      .createHash('md5')
      .update(sql + JSON.stringify(params))
      .digest('hex');
    return `query:${hash}`;
  }

  private async invalidateRelatedCache(sql: string): Promise<void> {
    // Simple cache invalidation based on table names
    const tables = this.extractTablesFromQuery(sql);
    
    for (const table of tables) {
      try {
        const keys = await this.redisClient?.keys(`${this.cacheConfig.keyPrefix || 'stagehub:'}*${table}*`);
        if (keys && keys.length > 0) {
          await this.redisClient?.del(keys);
        }
      } catch (error) {
        this.logger.error('Error invalidating related cache:', error);
      }
    }
  }

  private extractTablesFromQuery(sql: string): string[] {
    const tables: string[] = [];
    const lowerSql = sql.toLowerCase();
    
    // Extract table names from FROM, JOIN, UPDATE, INSERT INTO, DELETE FROM
    const patterns = [
      /from\s+(\w+)/gi,
      /join\s+(\w+)/gi,
      /update\s+(\w+)/gi,
      /insert\s+into\s+(\w+)/gi,
      /delete\s+from\s+(\w+)/gi
    ];
    
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(lowerSql)) !== null) {
        tables.push(match[1]);
      }
    }
    
    return [...new Set(tables)]; // Remove duplicates
  }

  async getHealthStatus(): Promise<{
    database: boolean;
    redis: boolean;
    poolConnections: number;
    redisMemory?: string;
  }> {
    const status = {
      database: false,
      redis: false,
      poolConnections: 0,
      redisMemory: undefined as string | undefined
    };

    try {
      // Check database connection
      const connection = await this.pool.getConnection();
      await connection.ping();
      await connection.release();
      status.database = true;
      status.poolConnections = this.pool._allConnections.length;
    } catch (error) {
      this.logger.error('Database health check failed:', error);
    }

    try {
      // Check Redis connection
      await this.redisClient?.ping();
      status.redis = true;
      
      // Get Redis memory usage
      const info = await this.redisClient?.info('memory');
      if (info) {
        const memoryMatch = info.match(/used_memory_human:(.+)/);
        if (memoryMatch) {
          status.redisMemory = memoryMatch[1].trim();
        }
      }
    } catch (error) {
      this.logger.error('Redis health check failed:', error);
    }

    return status;
  }

  async getPoolStats(): Promise<{
    totalConnections: number;
    freeConnections: number;
    acquiringConnections: number;
    queuedRequests: number;
  }> {
    return {
      totalConnections: this.pool._allConnections.length,
      freeConnections: this.pool._freeConnections.length,
      acquiringConnections: this.pool._acquiringConnections.length,
      queuedRequests: this.pool._connectionQueue.length
    };
  }
}

export default DatabaseService;
