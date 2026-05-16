import { createLogger } from 'winston';
import { DatabaseService } from './database.service';
import { CacheService } from './cache.service';
import { EventEmitter } from 'events';

export interface SystemMetrics {
  timestamp: Date;
  cpu: {
    usage: number;
    loadAverage: number[];
    cores: number;
  };
  memory: {
    total: number;
    used: number;
    free: number;
    percentage: number;
    heapUsed?: number;
    heapTotal?: number;
  };
  disk: {
    total: number;
    used: number;
    free: number;
    percentage: number;
  };
  network: {
    bytesIn: number;
    bytesOut: number;
    packetsIn: number;
    packetsOut: number;
    connections: number;
  };
  process: {
    pid: number;
    uptime: number;
    cpuUsage: number;
    memoryUsage: number;
  };
}

export interface ApplicationMetrics {
  timestamp: Date;
  requests: {
    total: number;
    success: number;
    error: number;
    averageResponseTime: number;
    requestsPerSecond: number;
  };
  database: {
    connections: number;
    queries: number;
    averageQueryTime: number;
    slowQueries: number;
  };
  cache: {
    hits: number;
    misses: number;
    hitRate: number;
    size: number;
    evictions: number;
  };
  websocket: {
    connections: number;
    messages: number;
    disconnections: number;
  };
  errors: {
    count: number;
    types: Record<string, number>;
    recent: Array<{
      timestamp: Date;
      message: string;
      stack?: string;
    }>;
  };
}

export interface HealthCheck {
  status: 'healthy' | 'warning' | 'critical';
  checks: Array<{
    name: string;
    status: 'pass' | 'warn' | 'fail';
    message?: string;
    duration: number;
    timestamp: Date;
  }>;
  timestamp: Date;
  duration: number;
}

export interface Alert {
  id: string;
  type: 'system' | 'application' | 'database' | 'network';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  timestamp: Date;
  resolved: boolean;
  resolvedAt?: Date;
  metadata?: Record<string, any>;
}

export interface MonitoringConfig {
  systemMetricsInterval: number;
  applicationMetricsInterval: number;
  healthCheckInterval: number;
  retentionPeriod: number; // in hours
  alertThresholds: {
    cpu: number;
    memory: number;
    disk: number;
    responseTime: number;
    errorRate: number;
    databaseConnections: number;
    cacheHitRate: number;
  };
  enableAlerts: boolean;
  enableNotifications: boolean;
}

export class MonitoringService extends EventEmitter {
  private dbService: DatabaseService;
  private cacheService: CacheService;
  private logger: createLogger.Logger;
  private config: MonitoringConfig;
  
  private systemMetricsHistory: SystemMetrics[] = [];
  private applicationMetricsHistory: ApplicationMetrics[] = [];
  private healthCheckHistory: HealthCheck[] = [];
  private alerts: Alert[] = [];
  
  private systemMetricsInterval?: NodeJS.Timeout;
  private applicationMetricsInterval?: NodeJS.Timeout;
  private healthCheckInterval?: NodeJS.Timeout;
  
  private isRunning = false;
  private startTime = Date.now();

  constructor(
    dbService: DatabaseService,
    cacheService: CacheService,
    config: MonitoringConfig
  ) {
    super();
    
    this.dbService = dbService;
    this.cacheService = cacheService;
    this.config = config;
    this.logger = createLogger({
      level: 'info',
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString()
      }
    });

    this.loadHistoricalData();
  }

  private async loadHistoricalData(): Promise<void> {
    try {
      // Load recent metrics from cache or database
      const cachedMetrics = await this.cacheService.get('monitoring:metrics');
      if (cachedMetrics) {
        const { systemMetrics, applicationMetrics, healthChecks, alerts } = cachedMetrics;
        this.systemMetricsHistory = systemMetrics || [];
        this.applicationMetricsHistory = applicationMetrics || [];
        this.healthCheckHistory = healthChecks || [];
        this.alerts = alerts || [];
      }
    } catch (error) {
      this.logger.warn('Failed to load historical monitoring data:', error);
    }
  }

  private async saveHistoricalData(): Promise<void> {
    try {
      const data = {
        systemMetrics: this.systemMetricsHistory.slice(-100), // Keep last 100 entries
        applicationMetrics: this.applicationMetricsHistory.slice(-100),
        healthChecks: this.healthCheckHistory.slice(-50),
        alerts: this.alerts.slice(-200)
      };
      
      await this.cacheService.set('monitoring:metrics', data, { ttl: 3600 }); // 1 hour
    } catch (error) {
      this.logger.warn('Failed to save historical monitoring data:', error);
    }
  }

  async start(): Promise<void> {
    if (this.isRunning) return;

    this.isRunning = true;
    this.logger.info('Starting monitoring service');

    // Start metrics collection
    this.systemMetricsInterval = setInterval(
      () => this.collectSystemMetrics(),
      this.config.systemMetricsInterval
    );

    this.applicationMetricsInterval = setInterval(
      () => this.collectApplicationMetrics(),
      this.config.applicationMetricsInterval
    );

    this.healthCheckInterval = setInterval(
      () => this.performHealthCheck(),
      this.config.healthCheckInterval
    );

    // Initial collection
    await this.collectSystemMetrics();
    await this.collectApplicationMetrics();
    await this.performHealthCheck();

    this.emit('started');
  }

  async stop(): Promise<void> {
    if (!this.isRunning) return;

    this.isRunning = false;
    this.logger.info('Stopping monitoring service');

    if (this.systemMetricsInterval) {
      clearInterval(this.systemMetricsInterval);
    }
    if (this.applicationMetricsInterval) {
      clearInterval(this.applicationMetricsInterval);
    }
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    await this.saveHistoricalData();
    this.emit('stopped');
  }

  private async collectSystemMetrics(): Promise<void> {
    try {
      const metrics: SystemMetrics = {
        timestamp: new Date(),
        cpu: await this.getCpuMetrics(),
        memory: await this.getMemoryMetrics(),
        disk: await this.getDiskMetrics(),
        network: await this.getNetworkMetrics(),
        process: await this.getProcessMetrics()
      };

      this.systemMetricsHistory.push(metrics);
      
      // Check for alerts
      this.checkSystemAlerts(metrics);
      
      // Keep history within retention period
      const cutoffTime = new Date(Date.now() - this.config.retentionPeriod * 60 * 60 * 1000);
      this.systemMetricsHistory = this.systemMetricsHistory.filter(m => m.timestamp > cutoffTime);

      this.emit('systemMetrics', metrics);
    } catch (error) {
      this.logger.error('Failed to collect system metrics:', error);
    }
  }

  private async collectApplicationMetrics(): Promise<void> {
    try {
      const metrics: ApplicationMetrics = {
        timestamp: new Date(),
        requests: await this.getRequestMetrics(),
        database: await this.getDatabaseMetrics(),
        cache: await this.getCacheMetrics(),
        websocket: await this.getWebSocketMetrics(),
        errors: await this.getErrorMetrics()
      };

      this.applicationMetricsHistory.push(metrics);
      
      // Check for alerts
      this.checkApplicationAlerts(metrics);
      
      // Keep history within retention period
      const cutoffTime = new Date(Date.now() - this.config.retentionPeriod * 60 * 60 * 1000);
      this.applicationMetricsHistory = this.applicationMetricsHistory.filter(m => m.timestamp > cutoffTime);

      this.emit('applicationMetrics', metrics);
    } catch (error) {
      this.logger.error('Failed to collect application metrics:', error);
    }
  }

  private async performHealthCheck(): Promise<void> {
    try {
      const startTime = Date.now();
      const checks: HealthCheck['checks'] = [];

      // Database health check
      checks.push(await this.checkDatabaseHealth());

      // Cache health check
      checks.push(await this.checkCacheHealth());

      // System health check
      checks.push(await this.checkSystemHealth());

      // Application health check
      checks.push(await this.checkApplicationHealth());

      const healthCheck: HealthCheck = {
        status: this.determineOverallHealth(checks),
        checks,
        timestamp: new Date(),
        duration: Date.now() - startTime
      };

      this.healthCheckHistory.push(healthCheck);
      
      // Keep history within retention period
      const cutoffTime = new Date(Date.now() - this.config.retentionPeriod * 60 * 60 * 1000);
      this.healthCheckHistory = this.healthCheckHistory.filter(h => h.timestamp > cutoffTime);

      this.emit('healthCheck', healthCheck);
    } catch (error) {
      this.logger.error('Failed to perform health check:', error);
    }
  }

  private async getCpuMetrics(): Promise<SystemMetrics['cpu']> {
    const cpus = require('os').cpus();
    const loadAvg = require('os').loadavg();
    
    // Calculate CPU usage
    let totalIdle = 0;
    let totalTick = 0;
    
    cpus.forEach(cpu => {
      for (const type in cpu.times) {
        totalTick += cpu.times[type as keyof typeof cpu.times];
      }
      totalIdle += cpu.times.idle;
    });
    
    const idle = totalIdle / cpus.length;
    const total = totalTick / cpus.length;
    const usage = 100 - (idle / total) * 100;

    return {
      usage: Math.round(usage * 100) / 100,
      loadAverage: loadAvg,
      cores: cpus.length
    };
  }

  private async getMemoryMetrics(): Promise<SystemMetrics['memory']> {
    const os = require('os');
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    const percentage = (used / total) * 100;

    const memUsage = process.memoryUsage();

    return {
      total,
      used,
      free,
      percentage: Math.round(percentage * 100) / 100,
      heapUsed: memUsage.heapUsed,
      heapTotal: memUsage.heapTotal
    };
  }

  private async getDiskMetrics(): Promise<SystemMetrics['disk']> {
    const fs = require('fs');
    const stats = fs.statSync('.');
    
    // This is a simplified disk usage calculation
    // In production, you'd use a proper disk usage library
    const total = 100 * 1024 * 1024 * 1024; // 100GB placeholder
    const used = 50 * 1024 * 1024 * 1024; // 50GB placeholder
    const free = total - used;
    const percentage = (used / total) * 100;

    return {
      total,
      used,
      free,
      percentage: Math.round(percentage * 100) / 100
    };
  }

  private async getNetworkMetrics(): Promise<SystemMetrics['network']> {
    // This is a simplified network metrics calculation
    // In production, you'd use system calls to get actual network stats
    return {
      bytesIn: Math.random() * 1000000,
      bytesOut: Math.random() * 1000000,
      packetsIn: Math.floor(Math.random() * 10000),
      packetsOut: Math.floor(Math.random() * 10000),
      connections: Math.floor(Math.random() * 100)
    };
  }

  private async getProcessMetrics(): Promise<SystemMetrics['process']> {
    const usage = process.cpuUsage();
    const memUsage = process.memoryUsage();
    
    return {
      pid: process.pid,
      uptime: Date.now() - this.startTime,
      cpuUsage: (usage.user + usage.system) / 1000000, // Convert to seconds
      memoryUsage: memUsage.rss
    };
  }

  private async getRequestMetrics(): Promise<ApplicationMetrics['requests']> {
    // Get request metrics from cache or database
    const cacheKey = 'metrics:requests';
    const cached = await this.cacheService.get(cacheKey);
    
    if (cached) {
      return cached;
    }

    // Default values if no cached data
    return {
      total: 0,
      success: 0,
      error: 0,
      averageResponseTime: 0,
      requestsPerSecond: 0
    };
  }

  private async getDatabaseMetrics(): Promise<ApplicationMetrics['database']> {
    try {
      const health = await this.dbService.healthCheck();
      
      return {
        connections: health.connections || 0,
        queries: health.queries || 0,
        averageQueryTime: health.averageQueryTime || 0,
        slowQueries: health.slowQueries || 0
      };
    } catch (error) {
      return {
        connections: 0,
        queries: 0,
        averageQueryTime: 0,
        slowQueries: 0
      };
    }
  }

  private async getCacheMetrics(): Promise<ApplicationMetrics['cache']> {
    try {
      const stats = await this.cacheService.getStats();
      
      return {
        hits: stats.hits || 0,
        misses: stats.misses || 0,
        hitRate: stats.hitRate || 0,
        size: stats.size || 0,
        evictions: stats.evictions || 0
      };
    } catch (error) {
      return {
        hits: 0,
        misses: 0,
        hitRate: 0,
        size: 0,
        evictions: 0
      };
    }
  }

  private async getWebSocketMetrics(): Promise<ApplicationMetrics['websocket']> {
    // Get WebSocket metrics from cache or database
    const cacheKey = 'metrics:websocket';
    const cached = await this.cacheService.get(cacheKey);
    
    if (cached) {
      return cached;
    }

    return {
      connections: 0,
      messages: 0,
      disconnections: 0
    };
  }

  private async getErrorMetrics(): Promise<ApplicationMetrics['errors']> {
    // Get error metrics from cache or database
    const cacheKey = 'metrics:errors';
    const cached = await this.cacheService.get(cacheKey);
    
    if (cached) {
      return cached;
    }

    return {
      count: 0,
      types: {},
      recent: []
    };
  }

  private async checkDatabaseHealth(): Promise<HealthCheck['checks'][0]> {
    const startTime = Date.now();
    
    try {
      await this.dbService.query('SELECT 1');
      
      return {
        name: 'database',
        status: 'pass',
        duration: Date.now() - startTime,
        timestamp: new Date()
      };
    } catch (error) {
      return {
        name: 'database',
        status: 'fail',
        message: error instanceof Error ? error.message : 'Unknown error',
        duration: Date.now() - startTime,
        timestamp: new Date()
      };
    }
  }

  private async checkCacheHealth(): Promise<HealthCheck['checks'][0]> {
    const startTime = Date.now();
    
    try {
      await this.cacheService.healthCheck();
      
      return {
        name: 'cache',
        status: 'pass',
        duration: Date.now() - startTime,
        timestamp: new Date()
      };
    } catch (error) {
      return {
        name: 'cache',
        status: 'fail',
        message: error instanceof Error ? error.message : 'Unknown error',
        duration: Date.now() - startTime,
        timestamp: new Date()
      };
    }
  }

  private async checkSystemHealth(): Promise<HealthCheck['checks'][0]> {
    const startTime = Date.now();
    
    try {
      const metrics = await this.getCpuMetrics();
      const memory = await this.getMemoryMetrics();
      
      if (metrics.usage > 90 || memory.percentage > 90) {
        return {
          name: 'system',
          status: 'warn',
          message: `High resource usage: CPU ${metrics.usage}%, Memory ${memory.percentage}%`,
          duration: Date.now() - startTime,
          timestamp: new Date()
        };
      }
      
      return {
        name: 'system',
        status: 'pass',
        duration: Date.now() - startTime,
        timestamp: new Date()
      };
    } catch (error) {
      return {
        name: 'system',
        status: 'fail',
        message: error instanceof Error ? error.message : 'Unknown error',
        duration: Date.now() - startTime,
        timestamp: new Date()
      };
    }
  }

  private async checkApplicationHealth(): Promise<HealthCheck['checks'][0]> {
    const startTime = Date.now();
    
    try {
      // Check if application is responding
      const uptime = Date.now() - this.startTime;
      
      return {
        name: 'application',
        status: 'pass',
        message: `Uptime: ${Math.floor(uptime / 1000)}s`,
        duration: Date.now() - startTime,
        timestamp: new Date()
      };
    } catch (error) {
      return {
        name: 'application',
        status: 'fail',
        message: error instanceof Error ? error.message : 'Unknown error',
        duration: Date.now() - startTime,
        timestamp: new Date()
      };
    }
  }

  private determineOverallHealth(checks: HealthCheck['checks']): HealthCheck['status'] {
    const failedChecks = checks.filter(c => c.status === 'fail');
    const warningChecks = checks.filter(c => c.status === 'warn');
    
    if (failedChecks.length > 0) {
      return 'critical';
    } else if (warningChecks.length > 0) {
      return 'warning';
    } else {
      return 'healthy';
    }
  }

  private checkSystemAlerts(metrics: SystemMetrics): void {
    if (!this.config.enableAlerts) return;

    // CPU alert
    if (metrics.cpu.usage > this.config.alertThresholds.cpu) {
      this.createAlert({
        type: 'system',
        severity: 'warning',
        title: 'High CPU Usage',
        message: `CPU usage is ${metrics.cpu.usage}%`,
        metadata: { cpuUsage: metrics.cpu.usage }
      });
    }

    // Memory alert
    if (metrics.memory.percentage > this.config.alertThresholds.memory) {
      this.createAlert({
        type: 'system',
        severity: 'warning',
        title: 'High Memory Usage',
        message: `Memory usage is ${metrics.memory.percentage}%`,
        metadata: { memoryUsage: metrics.memory.percentage }
      });
    }

    // Disk alert
    if (metrics.disk.percentage > this.config.alertThresholds.disk) {
      this.createAlert({
        type: 'system',
        severity: 'warning',
        title: 'High Disk Usage',
        message: `Disk usage is ${metrics.disk.percentage}%`,
        metadata: { diskUsage: metrics.disk.percentage }
      });
    }
  }

  private checkApplicationAlerts(metrics: ApplicationMetrics): void {
    if (!this.config.enableAlerts) return;

    // Response time alert
    if (metrics.requests.averageResponseTime > this.config.alertThresholds.responseTime) {
      this.createAlert({
        type: 'application',
        severity: 'warning',
        title: 'Slow Response Time',
        message: `Average response time is ${metrics.requests.averageResponseTime}ms`,
        metadata: { responseTime: metrics.requests.averageResponseTime }
      });
    }

    // Error rate alert
    const errorRate = metrics.requests.total > 0 
      ? (metrics.requests.error / metrics.requests.total) * 100 
      : 0;
    
    if (errorRate > this.config.alertThresholds.errorRate) {
      this.createAlert({
        type: 'application',
        severity: 'critical',
        title: 'High Error Rate',
        message: `Error rate is ${errorRate.toFixed(2)}%`,
        metadata: { errorRate }
      });
    }

    // Database connections alert
    if (metrics.database.connections > this.config.alertThresholds.databaseConnections) {
      this.createAlert({
        type: 'database',
        severity: 'warning',
        title: 'High Database Connections',
        message: `Database connections: ${metrics.database.connections}`,
        metadata: { connections: metrics.database.connections }
      });
    }

    // Cache hit rate alert
    if (metrics.cache.hitRate < this.config.alertThresholds.cacheHitRate) {
      this.createAlert({
        type: 'application',
        severity: 'warning',
        title: 'Low Cache Hit Rate',
        message: `Cache hit rate is ${metrics.cache.hitRate.toFixed(2)}%`,
        metadata: { hitRate: metrics.cache.hitRate }
      });
    }
  }

  private createAlert(alertData: Omit<Alert, 'id' | 'timestamp' | 'resolved'>): void {
    const alert: Alert = {
      ...alertData,
      id: `alert_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`,
      timestamp: new Date(),
      resolved: false
    };

    this.alerts.push(alert);
    
    // Keep only recent alerts
    this.alerts = this.alerts.slice(-200);

    this.emit('alert', alert);

    if (this.config.enableNotifications) {
      this.sendNotification(alert);
    }
  }

  private async sendNotification(alert: Alert): Promise<void> {
    // Implementation would send notification via email, Slack, etc.
    this.logger.warn('Alert notification:', alert);
  }

  // Public API methods
  async getSystemMetrics(limit: number = 100): Promise<SystemMetrics[]> {
    return this.systemMetricsHistory.slice(-limit);
  }

  async getApplicationMetrics(limit: number = 100): Promise<ApplicationMetrics[]> {
    return this.applicationMetricsHistory.slice(-limit);
  }

  async getHealthChecks(limit: number = 50): Promise<HealthCheck[]> {
    return this.healthCheckHistory.slice(-limit);
  }

  async getAlerts(resolved?: boolean): Promise<Alert[]> {
    if (resolved !== undefined) {
      return this.alerts.filter(alert => alert.resolved === resolved);
    }
    return this.alerts;
  }

  async resolveAlert(alertId: string): Promise<boolean> {
    const alert = this.alerts.find(a => a.id === alertId);
    if (!alert) return false;

    alert.resolved = true;
    alert.resolvedAt = new Date();

    this.emit('alertResolved', alert);
    return true;
  }

  async getDashboardData(): Promise<{
    system: SystemMetrics | null;
    application: ApplicationMetrics | null;
    health: HealthCheck | null;
    alerts: Alert[];
    uptime: number;
  }> {
    const latestSystem = this.systemMetricsHistory[this.systemMetricsHistory.length - 1] || null;
    const latestApplication = this.applicationMetricsHistory[this.applicationMetricsHistory.length - 1] || null;
    const latestHealth = this.healthCheckHistory[this.healthCheckHistory.length - 1] || null;
    const activeAlerts = this.alerts.filter(a => !a.resolved);

    return {
      system: latestSystem,
      application: latestApplication,
      health: latestHealth,
      alerts: activeAlerts,
      uptime: Date.now() - this.startTime
    };
  }

  async healthCheck(): Promise<{
    healthy: boolean;
    isRunning: boolean;
    uptime: number;
    metricsCollected: number;
    alerts: number;
  }> {
    const activeAlerts = this.alerts.filter(a => !a.resolved);
    const criticalAlerts = activeAlerts.filter(a => a.severity === 'critical');

    return {
      healthy: criticalAlerts.length === 0,
      isRunning: this.isRunning,
      uptime: Date.now() - this.startTime,
      metricsCollected: this.systemMetricsHistory.length + this.applicationMetricsHistory.length,
      alerts: activeAlerts.length
    };
  }
}

export default MonitoringService;
