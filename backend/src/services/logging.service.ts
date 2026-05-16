import { createLogger, format, transports, Logger } from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { DatabaseService } from './database.service';
import { CacheService } from './cache.service';

export interface LogEntry {
  id?: string;
  timestamp: Date;
  level: 'error' | 'warn' | 'info' | 'debug';
  message: string;
  meta?: Record<string, any>;
  userId?: number;
  sessionId?: string;
  requestId?: string;
  ip?: string;
  userAgent?: string;
  method?: string;
  url?: string;
  statusCode?: number;
  responseTime?: number;
  error?: {
    name: string;
    message: string;
    stack?: string;
    code?: string;
  };
}

export interface LogStats {
  totalLogs: number;
  errorCount: number;
  warnCount: number;
  infoCount: number;
  debugCount: number;
  avgResponseTime: number;
  topErrors: Array<{ message: string; count: number }>;
  topIPs: Array<{ ip: string; count: number }>;
  logsByHour: Array<{ hour: string; count: number }>;
}

export interface LogFilter {
  level?: string;
  startDate?: Date;
  endDate?: Date;
  userId?: number;
  sessionId?: string;
  ip?: string;
  method?: string;
  url?: string;
  statusCode?: number;
  search?: string;
}

export class LoggingService {
  private logger: Logger;
  private dbService: DatabaseService;
  private cacheService: CacheService;
  private logBuffer: LogEntry[] = [];
  private bufferSize: number;
  private flushInterval: number;
  private flushTimer?: NodeJS.Timeout;

  constructor(
    dbService: DatabaseService,
    cacheService: CacheService,
    options: {
      bufferSize?: number;
      flushInterval?: number;
      logLevel?: string;
      logToFile?: boolean;
      logToDatabase?: boolean;
      logDir?: string;
    } = {}
  ) {
    this.dbService = dbService;
    this.cacheService = cacheService;
    this.bufferSize = options.bufferSize || 100;
    this.flushInterval = options.flushInterval || 5000;

    // Create Winston logger
    this.logger = createLogger({
      level: options.logLevel || 'info',
      format: format.combine(
        format.timestamp(),
        format.errors({ stack: true }),
        format.json()
      ),
      defaultMeta: {
        service: 'stagehub-backend'
      },
      transports: [
        // Console transport for development
        new transports.Console({
          format: format.combine(
            format.colorize(),
            format.simple()
          )
        })
      ]
    });

    // Add file transport if enabled
    if (options.logToFile !== false) {
      this.addFileTransports(options.logDir || 'logs');
    }

    // Start flush timer if database logging is enabled
    if (options.logToDatabase !== false) {
      this.startFlushTimer();
    }
  }

  private addFileTransports(logDir: string): void {
    // Error log file
    this.logger.add(new DailyRotateFile({
      filename: `${logDir}/error-%DATE%.log`,
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      maxSize: '20m',
      maxFiles: '14d',
      format: format.combine(
        format.timestamp(),
        format.json()
      )
    }));

    // Combined log file
    this.logger.add(new DailyRotateFile({
      filename: `${logDir}/combined-%DATE%.log`,
      datePattern: 'YYYY-MM-DD',
      maxSize: '20m',
      maxFiles: '14d',
      format: format.combine(
        format.timestamp(),
        format.json()
      )
    }));
  }

  private startFlushTimer(): void {
    this.flushTimer = setInterval(() => {
      this.flushBuffer();
    }, this.flushInterval);
  }

  private async flushBuffer(): Promise<void> {
    if (this.logBuffer.length === 0) return;

    const logsToFlush = [...this.logBuffer];
    this.logBuffer = [];

    try {
      await this.saveLogsToDatabase(logsToFlush);
    } catch (error) {
      console.error('Failed to flush logs to database:', error);
      // Re-add logs to buffer for retry
      this.logBuffer.unshift(...logsToFlush);
    }
  }

  private async saveLogsToDatabase(logs: LogEntry[]): Promise<void> {
    if (logs.length === 0) return;

    const values = logs.map(log => [
      log.id || this.generateLogId(),
      log.timestamp,
      log.level,
      log.message,
      JSON.stringify(log.meta || {}),
      log.userId || null,
      log.sessionId || null,
      log.requestId || null,
      log.ip || null,
      log.userAgent || null,
      log.method || null,
      log.url || null,
      log.statusCode || null,
      log.responseTime || null,
      log.error ? JSON.stringify(log.error) : null
    ]);

    await this.dbService.execute(
      `INSERT INTO logs (
        id, timestamp, level, message, meta, userId, sessionId, requestId,
        ip, userAgent, method, url, statusCode, responseTime, error
      ) VALUES ${values.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
      values.flat()
    );
  }

  private generateLogId(): string {
    return `log_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
  }

  // Logging methods
  error(message: string, meta?: Record<string, any>): void {
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level: 'error',
      message,
      meta,
      ...this.extractRequestInfo(meta)
    };

    this.logger.error(message, meta);
    this.addToBuffer(logEntry);
  }

  warn(message: string, meta?: Record<string, any>): void {
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level: 'warn',
      message,
      meta,
      ...this.extractRequestInfo(meta)
    };

    this.logger.warn(message, meta);
    this.addToBuffer(logEntry);
  }

  info(message: string, meta?: Record<string, any>): void {
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level: 'info',
      message,
      meta,
      ...this.extractRequestInfo(meta)
    };

    this.logger.info(message, meta);
    this.addToBuffer(logEntry);
  }

  debug(message: string, meta?: Record<string, any>): void {
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level: 'debug',
      message,
      meta,
      ...this.extractRequestInfo(meta)
    };

    this.logger.debug(message, meta);
    this.addToBuffer(logEntry);
  }

  // HTTP request logging
  logRequest(req: any, res: any, startTime: number): void {
    const responseTime = Date.now() - startTime;
    const level = res.statusCode >= 400 ? 'error' : res.statusCode >= 300 ? 'warn' : 'info';

    const logEntry: LogEntry = {
      timestamp: new Date(),
      level,
      message: `${req.method} ${req.url} ${res.statusCode}`,
      meta: {
        httpVersion: req.httpVersion,
        headers: req.headers,
        query: req.query,
        body: req.body
      },
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      responseTime,
      ip: req.ip || req.connection.remoteAddress,
      userAgent: req.headers['user-agent'],
      sessionId: req.sessionId,
      requestId: req.requestId,
      userId: req.user?.id
    };

    this.logger[level](logEntry.message, logEntry.meta);
    this.addToBuffer(logEntry);
  }

  // Error logging with stack trace
  logError(error: Error, context?: Record<string, any>): void {
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level: 'error',
      message: error.message,
      meta: context,
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
        code: (error as any).code
      },
      ...this.extractRequestInfo(context)
    };

    this.logger.error(error.message, { ...context, error: logEntry.error });
    this.addToBuffer(logEntry);
  }

  // User activity logging
  logUserActivity(userId: number, action: string, details?: Record<string, any>): void {
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level: 'info',
      message: `User ${action}`,
      meta: {
        action,
        ...details
      },
      userId
    };

    this.logger.info(logEntry.message, logEntry.meta);
    this.addToBuffer(logEntry);
  }

  // Security event logging
  logSecurityEvent(event: string, details: Record<string, any>): void {
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level: 'warn',
      message: `Security event: ${event}`,
      meta: {
        securityEvent: event,
        ...details
      }
    };

    this.logger.warn(logEntry.message, logEntry.meta);
    this.addToBuffer(logEntry);
  }

  // Performance logging
  logPerformance(operation: string, duration: number, details?: Record<string, any>): void {
    const level = duration > 5000 ? 'warn' : duration > 2000 ? 'info' : 'debug';
    
    const logEntry: LogEntry = {
      timestamp: new Date(),
      level,
      message: `Performance: ${operation} took ${duration}ms`,
      meta: {
        operation,
        duration,
        ...details
      }
    };

    this.logger[level](logEntry.message, logEntry.meta);
    this.addToBuffer(logEntry);
  }

  private addToBuffer(logEntry: LogEntry): void {
    this.logBuffer.push(logEntry);

    if (this.logBuffer.length >= this.bufferSize) {
      this.flushBuffer();
    }
  }

  private extractRequestInfo(meta?: Record<string, any>): Partial<LogEntry> {
    if (!meta) return {};

    return {
      userId: meta.userId,
      sessionId: meta.sessionId,
      requestId: meta.requestId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      method: meta.method,
      url: meta.url,
      statusCode: meta.statusCode,
      responseTime: meta.responseTime
    };
  }

  // Query methods
  async getLogs(filter: LogFilter = {}, page: number = 1, limit: number = 50): Promise<{
    logs: LogEntry[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    try {
      const offset = (page - 1) * limit;
      let whereClause = 'WHERE 1=1';
      const params: any[] = [];

      // Build WHERE clause
      if (filter.level) {
        whereClause += ' AND level = ?';
        params.push(filter.level);
      }

      if (filter.startDate) {
        whereClause += ' AND timestamp >= ?';
        params.push(filter.startDate);
      }

      if (filter.endDate) {
        whereClause += ' AND timestamp <= ?';
        params.push(filter.endDate);
      }

      if (filter.userId) {
        whereClause += ' AND userId = ?';
        params.push(filter.userId);
      }

      if (filter.sessionId) {
        whereClause += ' AND sessionId = ?';
        params.push(filter.sessionId);
      }

      if (filter.ip) {
        whereClause += ' AND ip = ?';
        params.push(filter.ip);
      }

      if (filter.method) {
        whereClause += ' AND method = ?';
        params.push(filter.method);
      }

      if (filter.url) {
        whereClause += ' AND url LIKE ?';
        params.push(`%${filter.url}%`);
      }

      if (filter.statusCode) {
        whereClause += ' AND statusCode = ?';
        params.push(filter.statusCode);
      }

      if (filter.search) {
        whereClause += ' AND (message LIKE ? OR meta LIKE ?)';
        params.push(`%${filter.search}%`, `%${filter.search}%`);
      }

      // Get total count
      const totalResult = await this.dbService.queryOne<{ total: number }>(
        `SELECT COUNT(*) as total FROM logs ${whereClause}`,
        params
      );

      // Get logs
      const logsResult = await this.dbService.query<any>(
        `SELECT * FROM logs ${whereClause} ORDER BY timestamp DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      const logs = logsResult.map(this.mapRowToLogEntry);
      const total = totalResult?.total || 0;
      const totalPages = Math.ceil(total / limit);

      return {
        logs,
        total,
        page,
        totalPages
      };
    } catch (error) {
      console.error('Failed to get logs:', error);
      throw error;
    }
  }

  async getLogStats(timeWindow: number = 24 * 60 * 60 * 1000): Promise<LogStats> {
    try {
      const startDate = new Date(Date.now() - timeWindow);

      const [totalResult, levelCounts, avgResponseTime, topErrors, topIPs, hourlyLogs] = await Promise.all([
        this.dbService.queryOne<{ total: number }>(
          'SELECT COUNT(*) as total FROM logs WHERE timestamp >= ?',
          [startDate]
        ),
        this.dbService.query<{ level: string; count: number }>(
          'SELECT level, COUNT(*) as count FROM logs WHERE timestamp >= ? GROUP BY level',
          [startDate]
        ),
        this.dbService.queryOne<{ avgResponse: number }>(
          'SELECT AVG(responseTime) as avgResponse FROM logs WHERE timestamp >= ? AND responseTime IS NOT NULL',
          [startDate]
        ),
        this.dbService.query<{ message: string; count: number }>(
          'SELECT message, COUNT(*) as count FROM logs WHERE timestamp >= ? AND level = "error" GROUP BY message ORDER BY count DESC LIMIT 10',
          [startDate]
        ),
        this.dbService.query<{ ip: string; count: number }>(
          'SELECT ip, COUNT(*) as count FROM logs WHERE timestamp >= ? AND ip IS NOT NULL GROUP BY ip ORDER BY count DESC LIMIT 10',
          [startDate]
        ),
        this.dbService.query<{ hour: string; count: number }>(
          `SELECT DATE_FORMAT(timestamp, '%Y-%m-%d %H:00:00') as hour, COUNT(*) as count 
           FROM logs WHERE timestamp >= ? 
           GROUP BY DATE_FORMAT(timestamp, '%Y-%m-%d %H:00:00') 
           ORDER BY hour`,
          [startDate]
        )
      ]);

      const levelStats = levelCounts.reduce((acc, row) => {
        acc[row.level.toLowerCase() + 'Count'] = row.count;
        return acc;
      }, {} as Record<string, number>);

      return {
        totalLogs: totalResult?.total || 0,
        errorCount: levelStats.errorCount || 0,
        warnCount: levelStats.warnCount || 0,
        infoCount: levelStats.infoCount || 0,
        debugCount: levelStats.debugCount || 0,
        avgResponseTime: avgResponseTime?.avgResponse || 0,
        topErrors: topErrors || [],
        topIPs: topIPs || [],
        logsByHour: hourlyLogs || []
      };
    } catch (error) {
      console.error('Failed to get log stats:', error);
      throw error;
    }
  }

  async getLogById(id: string): Promise<LogEntry | null> {
    try {
      const result = await this.dbService.queryOne<any>(
        'SELECT * FROM logs WHERE id = ?',
        [id]
      );

      return result ? this.mapRowToLogEntry(result) : null;
    } catch (error) {
      console.error('Failed to get log by ID:', error);
      return null;
    }
  }

  private mapRowToLogEntry(row: any): LogEntry {
    return {
      id: row.id,
      timestamp: row.timestamp,
      level: row.level,
      message: row.message,
      meta: row.meta ? JSON.parse(row.meta) : undefined,
      userId: row.userId,
      sessionId: row.sessionId,
      requestId: row.requestId,
      ip: row.ip,
      userAgent: row.userAgent,
      method: row.method,
      url: row.url,
      statusCode: row.statusCode,
      responseTime: row.responseTime,
      error: row.error ? JSON.parse(row.error) : undefined
    };
  }

  // Log management
  async cleanupOldLogs(daysToKeep: number = 30): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

      const result = await this.dbService.execute(
        'DELETE FROM logs WHERE timestamp < ?',
        [cutoffDate]
      );

      const deletedCount = result.affectedRows || 0;
      
      this.logger.info('Old logs cleaned up', { deletedCount, daysToKeep });
      
      return deletedCount;
    } catch (error) {
      this.logger.error('Failed to cleanup old logs:', error);
      throw error;
    }
  }

  async exportLogs(filter: LogFilter = {}, format: 'json' | 'csv' = 'json'): Promise<any> {
    try {
      const logs = await this.getLogs(filter, 1, 10000); // Get up to 10k logs

      if (format === 'csv') {
        const headers = ['timestamp', 'level', 'message', 'userId', 'ip', 'method', 'url', 'statusCode', 'responseTime'];
        const csvData = [
          headers.join(','),
          ...logs.logs.map(log => [
            log.timestamp.toISOString(),
            log.level,
            `"${log.message.replace(/"/g, '""')}"`,
            log.userId || '',
            log.ip || '',
            log.method || '',
            log.url || '',
            log.statusCode || '',
            log.responseTime || ''
          ].join(','))
        ].join('\n');

        return csvData;
      }

      return logs.logs;
    } catch (error) {
      this.logger.error('Failed to export logs:', error);
      throw error;
    }
  }

  // Health check
  async healthCheck(): Promise<{
    healthy: boolean;
    bufferSize: number;
    totalLogs: number;
    recentErrors: number;
    databaseConnected: boolean;
  }> {
    try {
      const stats = await this.getLogStats(60 * 60 * 1000); // Last hour
      const dbHealth = await this.dbService.healthCheck();

      return {
        healthy: dbHealth.healthy,
        bufferSize: this.logBuffer.length,
        totalLogs: stats.totalLogs,
        recentErrors: stats.errorCount,
        databaseConnected: dbHealth.healthy
      };
    } catch (error) {
      this.logger.error('Logging service health check failed:', error);
      return {
        healthy: false,
        bufferSize: this.logBuffer.length,
        totalLogs: 0,
        recentErrors: 0,
        databaseConnected: false
      };
    }
  }

  // Graceful shutdown
  async shutdown(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }

    // Flush remaining logs
    await this.flushBuffer();

    this.logger.info('Logging service shutdown completed');
  }
}

export default LoggingService;
