import { createLogger } from 'winston';
import { DatabaseService } from './database.service';
import { CacheService } from './cache.service';

interface AnalyticsEvent {
  eventType: string;
  userId?: number;
  sessionId?: string;
  properties?: Record<string, any>;
  timestamp: Date;
  ip?: string;
  userAgent?: string;
  referrer?: string;
}

interface AnalyticsMetrics {
  totalEvents: number;
  uniqueUsers: number;
  activeSessions: number;
  topEvents: Array<{ eventType: string; count: number }>;
  userRetention: {
    daily: number;
    weekly: number;
    monthly: number;
  };
  performance: {
    avgResponseTime: number;
    errorRate: number;
    uptime: number;
  };
  traffic: {
    pageViews: number;
    uniqueVisitors: number;
    bounceRate: number;
    avgSessionDuration: number;
  };
}

interface TimeSeriesData {
  timestamp: Date;
  value: number;
  label?: string;
}

interface UserAnalytics {
  userId: number;
  totalEvents: number;
  firstSeen: Date;
  lastSeen: Date;
  sessionCount: number;
  avgSessionDuration: number;
  topEvents: Array<{ eventType: string; count: number }>;
  retentionScore: number;
}

export class AnalyticsService {
  private dbService: DatabaseService;
  private cacheService: CacheService;
  private logger: createLogger.Logger;

  constructor(dbService: DatabaseService, cacheService: CacheService) {
    this.dbService = dbService;
    this.cacheService = cacheService;
    this.logger = createLogger({
      level: 'info',
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString()
      }
    });
  }

  // Event tracking
  async trackEvent(event: Omit<AnalyticsEvent, 'timestamp'>): Promise<void> {
    try {
      const analyticsEvent: AnalyticsEvent = {
        ...event,
        timestamp: new Date()
      };

      // Store in database
      await this.dbService.execute(
        `INSERT INTO analytics_events (eventType, userId, sessionId, properties, timestamp, ip, userAgent, referrer) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          analyticsEvent.eventType,
          analyticsEvent.userId || null,
          analyticsEvent.sessionId || null,
          JSON.stringify(analyticsEvent.properties || {}),
          analyticsEvent.timestamp,
          analyticsEvent.ip || null,
          analyticsEvent.userAgent || null,
          analyticsEvent.referrer || null
        ]
      );

      // Update cache for real-time metrics
      await this.updateRealTimeMetrics(analyticsEvent);

      this.logger.info('Analytics event tracked', { eventType: event.eventType, userId: event.userId });
    } catch (error) {
      this.logger.error('Failed to track analytics event:', error);
      throw error;
    }
  }

  async trackBatchEvents(events: Omit<AnalyticsEvent, 'timestamp'>[]): Promise<void> {
    try {
      const timestamp = new Date();
      const values = events.map(event => [
        event.eventType,
        event.userId || null,
        event.sessionId || null,
        JSON.stringify(event.properties || {}),
        timestamp,
        event.ip || null,
        event.userAgent || null,
        event.referrer || null
      ]);

      await this.dbService.execute(
        `INSERT INTO analytics_events (eventType, userId, sessionId, properties, timestamp, ip, userAgent, referrer) 
         VALUES ${values.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
        values.flat()
      );

      // Update cache for real-time metrics
      for (const event of events) {
        await this.updateRealTimeMetrics({ ...event, timestamp });
      }

      this.logger.info('Batch analytics events tracked', { count: events.length });
    } catch (error) {
      this.logger.error('Failed to track batch analytics events:', error);
      throw error;
    }
  }

  private async updateRealTimeMetrics(event: AnalyticsEvent): Promise<void> {
    try {
      const cacheKey = `analytics:realtime:${new Date().toISOString().split('T')[0]}`;
      
      // Get current metrics
      const currentMetrics = await this.cacheService.get<any>(cacheKey) || {
        totalEvents: 0,
        uniqueUsers: new Set(),
        activeSessions: new Set(),
        eventCounts: {}
      };

      // Update metrics
      currentMetrics.totalEvents++;
      if (event.userId) currentMetrics.uniqueUsers.add(event.userId);
      if (event.sessionId) currentMetrics.activeSessions.add(event.sessionId);
      currentMetrics.eventCounts[event.eventType] = (currentMetrics.eventCounts[event.eventType] || 0) + 1;

      // Store back in cache with 1-hour TTL
      await this.cacheService.set(cacheKey, {
        ...currentMetrics,
        uniqueUsers: Array.from(currentMetrics.uniqueUsers),
        activeSessions: Array.from(currentMetrics.activeSessions)
      }, { ttl: 3600 });
    } catch (error) {
      this.logger.error('Failed to update real-time metrics:', error);
    }
  }

  // Metrics retrieval
  async getMetrics(startDate?: Date, endDate?: Date): Promise<AnalyticsMetrics> {
    try {
      const cacheKey = `analytics:metrics:${startDate?.toISOString() || 'all'}:${endDate?.toISOString() || 'all'}`;
      
      // Try to get from cache first
      const cachedMetrics = await this.cacheService.get<AnalyticsMetrics>(cacheKey);
      if (cachedMetrics) {
        return cachedMetrics;
      }

      // Build date filter
      let dateFilter = '';
      const params: any[] = [];
      
      if (startDate && endDate) {
        dateFilter = 'WHERE timestamp BETWEEN ? AND ?';
        params.push(startDate, endDate);
      } else if (startDate) {
        dateFilter = 'WHERE timestamp >= ?';
        params.push(startDate);
      } else if (endDate) {
        dateFilter = 'WHERE timestamp <= ?';
        params.push(endDate);
      }

      // Get total events
      const totalEventsResult = await this.dbService.queryOne<{ total: number }>(
        `SELECT COUNT(*) as total FROM analytics_events ${dateFilter}`,
        params
      );

      // Get unique users
      const uniqueUsersResult = await this.dbService.queryOne<{ unique: number }>(
        `SELECT COUNT(DISTINCT userId) as unique FROM analytics_events ${dateFilter}`,
        params
      );

      // Get active sessions
      const activeSessionsResult = await this.dbService.queryOne<{ sessions: number }>(
        `SELECT COUNT(DISTINCT sessionId) as sessions FROM analytics_events ${dateFilter}`,
        params
      );

      // Get top events
      const topEventsResult = await this.dbService.query<{ eventType: string; count: number }>(
        `SELECT eventType, COUNT(*) as count FROM analytics_events ${dateFilter} 
         GROUP BY eventType ORDER BY count DESC LIMIT 10`,
        params
      );

      // Calculate retention metrics
      const retentionMetrics = await this.calculateRetentionMetrics(startDate, endDate);

      // Get performance metrics
      const performanceMetrics = await this.getPerformanceMetrics(startDate, endDate);

      // Get traffic metrics
      const trafficMetrics = await this.getTrafficMetrics(startDate, endDate);

      const metrics: AnalyticsMetrics = {
        totalEvents: totalEventsResult?.total || 0,
        uniqueUsers: uniqueUsersResult?.unique || 0,
        activeSessions: activeSessionsResult?.sessions || 0,
        topEvents: topEventsResult || [],
        userRetention: retentionMetrics,
        performance: performanceMetrics,
        traffic: trafficMetrics
      };

      // Cache for 5 minutes
      await this.cacheService.set(cacheKey, metrics, { ttl: 300 });

      return metrics;
    } catch (error) {
      this.logger.error('Failed to get analytics metrics:', error);
      throw error;
    }
  }

  private async calculateRetentionMetrics(startDate?: Date, endDate?: Date): Promise<{ daily: number; weekly: number; monthly: number }> {
    try {
      const now = new Date();
      const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

      // Get users who were active in each period
      const [dayUsers, weekUsers, monthUsers, currentUsers] = await Promise.all([
        this.dbService.query<{ userId: number }>(
          'SELECT DISTINCT userId FROM analytics_events WHERE timestamp >= ? AND userId IS NOT NULL',
          [dayAgo]
        ),
        this.dbService.query<{ userId: number }>(
          'SELECT DISTINCT userId FROM analytics_events WHERE timestamp >= ? AND userId IS NOT NULL',
          [weekAgo]
        ),
        this.dbService.query<{ userId: number }>(
          'SELECT DISTINCT userId FROM analytics_events WHERE timestamp >= ? AND userId IS NOT NULL',
          [monthAgo]
        ),
        this.dbService.query<{ userId: number }>(
          'SELECT DISTINCT userId FROM analytics_events WHERE timestamp >= ? AND userId IS NOT NULL',
          [dayAgo]
        )
      ]);

      const currentUserIdSet = new Set(currentUsers.map(u => u.userId));
      
      const dailyRetention = dayUsers.length > 0 ? 
        currentUserIdSet.size / new Set(dayUsers.map(u => u.userId)).size : 0;
      
      const weeklyRetention = weekUsers.length > 0 ? 
        currentUserIdSet.size / new Set(weekUsers.map(u => u.userId)).size : 0;
      
      const monthlyRetention = monthUsers.length > 0 ? 
        currentUserIdSet.size / new Set(monthUsers.map(u => u.userId)).size : 0;

      return {
        daily: Math.round(dailyRetention * 100) / 100,
        weekly: Math.round(weeklyRetention * 100) / 100,
        monthly: Math.round(monthlyRetention * 100) / 100
      };
    } catch (error) {
      this.logger.error('Failed to calculate retention metrics:', error);
      return { daily: 0, weekly: 0, monthly: 0 };
    }
  }

  private async getPerformanceMetrics(startDate?: Date, endDate?: Date): Promise<{ avgResponseTime: number; errorRate: number; uptime: number }> {
    try {
      // In production, this would come from performance monitoring data
      // For now, return zeros to allow real data input
      return {
        avgResponseTime: 0,
        errorRate: 0,
        uptime: 0
      };
    } catch (error) {
      this.logger.error('Failed to get performance metrics:', error);
      return { avgResponseTime: 0, errorRate: 0, uptime: 0 };
    }
  }

  private async getTrafficMetrics(startDate?: Date, endDate?: Date): Promise<{ pageViews: number; uniqueVisitors: number; bounceRate: number; avgSessionDuration: number }> {
    try {
      let dateFilter = '';
      const params: any[] = [];
      
      if (startDate && endDate) {
        dateFilter = 'WHERE timestamp BETWEEN ? AND ?';
        params.push(startDate, endDate);
      } else if (startDate) {
        dateFilter = 'WHERE timestamp >= ?';
        params.push(startDate);
      } else if (endDate) {
        dateFilter = 'WHERE timestamp <= ?';
        params.push(endDate);
      }

      // Get page views (count of page_view events)
      const pageViewsResult = await this.dbService.queryOne<{ pageViews: number }>(
        `SELECT COUNT(*) as pageViews FROM analytics_events ${dateFilter} AND eventType = 'page_view'`,
        params
      );

      // Get unique visitors
      const uniqueVisitorsResult = await this.dbService.queryOne<{ uniqueVisitors: number }>(
        `SELECT COUNT(DISTINCT userId) as uniqueVisitors FROM analytics_events ${dateFilter} AND eventType = 'page_view'`,
        params
      );

      // Calculate bounce rate (sessions with only one page view)
      const bounceRateResult = await this.dbService.queryOne<{ bounceRate: number }>(
        `SELECT 
         (SELECT COUNT(*) FROM (
           SELECT sessionId, COUNT(*) as pageCount 
           FROM analytics_events ${dateFilter} 
           WHERE eventType = 'page_view' 
           GROUP BY sessionId
         ) as sessions WHERE pageCount = 1) / 
         (SELECT COUNT(DISTINCT sessionId) FROM analytics_events ${dateFilter} WHERE eventType = 'page_view') as bounceRate`,
        params
      );

      // Get average session duration
      const avgSessionDurationResult = await this.dbService.queryOne<{ avgDuration: number }>(
        `SELECT AVG(duration) as avgDuration FROM (
          SELECT 
            sessionId,
            MAX(timestamp) - MIN(timestamp) as duration
          FROM analytics_events ${dateFilter}
          WHERE eventType = 'page_view'
          GROUP BY sessionId
        ) as sessions`,
        params
      );

      return {
        pageViews: pageViewsResult?.pageViews || 0,
        uniqueVisitors: uniqueVisitorsResult?.uniqueVisitors || 0,
        bounceRate: bounceRateResult?.bounceRate || 0,
        avgSessionDuration: avgSessionDurationResult?.avgDuration || 0
      };
    } catch (error) {
      this.logger.error('Failed to get traffic metrics:', error);
      return { pageViews: 0, uniqueVisitors: 0, bounceRate: 0, avgSessionDuration: 0 };
    }
  }

  // Time series data
  async getTimeSeriesData(eventType: string, interval: 'hour' | 'day' | 'week' | 'month', startDate: Date, endDate: Date): Promise<TimeSeriesData[]> {
    try {
      const cacheKey = `analytics:timeseries:${eventType}:${interval}:${startDate.toISOString()}:${endDate.toISOString()}`;
      
      // Try to get from cache first
      const cachedData = await this.cacheService.get<TimeSeriesData[]>(cacheKey);
      if (cachedData) {
        return cachedData;
      }

      let dateFormat: string;
      switch (interval) {
        case 'hour':
          dateFormat = '%Y-%m-%d %H:00:00';
          break;
        case 'day':
          dateFormat = '%Y-%m-%d';
          break;
        case 'week':
          dateFormat = '%Y-%u';
          break;
        case 'month':
          dateFormat = '%Y-%m';
          break;
      }

      const result = await this.dbService.query<{ timeGroup: string; count: number }>(
        `SELECT 
         DATE_FORMAT(timestamp, '${dateFormat}') as timeGroup,
         COUNT(*) as count
         FROM analytics_events
         WHERE eventType = ? AND timestamp BETWEEN ? AND ?
         GROUP BY timeGroup
         ORDER BY timeGroup`,
        [eventType, startDate, endDate]
      );

      const timeSeriesData: TimeSeriesData[] = result.map(row => ({
        timestamp: new Date(row.timeGroup),
        value: row.count,
        label: row.timeGroup
      }));

      // Cache for 10 minutes
      await this.cacheService.set(cacheKey, timeSeriesData, { ttl: 600 });

      return timeSeriesData;
    } catch (error) {
      this.logger.error('Failed to get time series data:', error);
      throw error;
    }
  }

  // User analytics
  async getUserAnalytics(userId: number): Promise<UserAnalytics> {
    try {
      const cacheKey = `analytics:user:${userId}`;
      
      // Try to get from cache first
      const cachedAnalytics = await this.cacheService.get<UserAnalytics>(cacheKey);
      if (cachedAnalytics) {
        return cachedAnalytics;
      }

      // Get user's events
      const eventsResult = await this.dbService.query<{ timestamp: Date; eventType: string; sessionId: string }>(
        'SELECT timestamp, eventType, sessionId FROM analytics_events WHERE userId = ? ORDER BY timestamp',
        [userId]
      );

      if (eventsResult.length === 0) {
        throw new Error('No analytics data found for user');
      }

      const events = eventsResult;
      const firstSeen = events[0].timestamp;
      const lastSeen = events[events.length - 1].timestamp;

      // Calculate session count
      const sessionSet = new Set(events.map(e => e.sessionId).filter(Boolean));
      const sessionCount = sessionSet.size;

      // Calculate average session duration
      const sessionDurations: number[] = [];
      const sessionsByTimestamp = new Map<string, typeof events>();

      for (const event of events) {
        if (event.sessionId) {
          if (!sessionsByTimestamp.has(event.sessionId)) {
            sessionsByTimestamp.set(event.sessionId, []);
          }
          sessionsByTimestamp.get(event.sessionId)!.push(event);
        }
      }

      for (const sessionEvents of sessionsByTimestamp.values()) {
        if (sessionEvents.length > 1) {
          const duration = sessionEvents[sessionEvents.length - 1].timestamp.getTime() - sessionEvents[0].timestamp.getTime();
          sessionDurations.push(duration);
        }
      }

      const avgSessionDuration = sessionDurations.length > 0 ? 
        sessionDurations.reduce((a, b) => a + b, 0) / sessionDurations.length : 0;

      // Get top events for this user
      const eventCounts = events.reduce((acc, event) => {
        acc[event.eventType] = (acc[event.eventType] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      const topEvents = Object.entries(eventCounts)
        .map(([eventType, count]) => ({ eventType, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      // Calculate retention score (0-1)
      const daysSinceFirstSeen = (Date.now() - firstSeen.getTime()) / (1000 * 60 * 60 * 24);
      const daysSinceLastSeen = (Date.now() - lastSeen.getTime()) / (1000 * 60 * 60 * 24);
      const retentionScore = Math.max(0, 1 - (daysSinceLastSeen / Math.max(daysSinceFirstSeen, 1)));

      const userAnalytics: UserAnalytics = {
        userId,
        totalEvents: events.length,
        firstSeen,
        lastSeen,
        sessionCount,
        avgSessionDuration,
        topEvents,
        retentionScore
      };

      // Cache for 5 minutes
      await this.cacheService.set(cacheKey, userAnalytics, { ttl: 300 });

      return userAnalytics;
    } catch (error) {
      this.logger.error('Failed to get user analytics:', error);
      throw error;
    }
  }

  // Funnel analysis
  async getFunnelAnalysis(steps: string[], startDate?: Date, endDate?: Date): Promise<Array<{ step: string; count: number; conversionRate: number }>> {
    try {
      const cacheKey = `analytics:funnel:${steps.join(':')}:${startDate?.toISOString() || 'all'}:${endDate?.toISOString() || 'all'}`;
      
      // Try to get from cache first
      const cachedFunnel = await this.cacheService.get<Array<{ step: string; count: number; conversionRate: number }>>(cacheKey);
      if (cachedFunnel) {
        return cachedFunnel;
      }

      let dateFilter = '';
      const params: any[] = [];
      
      if (startDate && endDate) {
        dateFilter = 'WHERE timestamp BETWEEN ? AND ?';
        params.push(startDate, endDate);
      } else if (startDate) {
        dateFilter = 'WHERE timestamp >= ?';
        params.push(startDate);
      } else if (endDate) {
        dateFilter = 'WHERE timestamp <= ?';
        params.push(endDate);
      }

      const funnelData = [];
      let previousCount = 0;

      for (const step of steps) {
        const result = await this.dbService.queryOne<{ count: number }>(
          `SELECT COUNT(DISTINCT userId) as count FROM analytics_events ${dateFilter} AND eventType = ?`,
          [...params, step]
        );

        const count = result?.count || 0;
        const conversionRate = previousCount > 0 ? count / previousCount : 1;

        funnelData.push({
          step,
          count,
          conversionRate
        });

        previousCount = count;
      }

      // Cache for 10 minutes
      await this.cacheService.set(cacheKey, funnelData, { ttl: 600 });

      return funnelData;
    } catch (error) {
      this.logger.error('Failed to get funnel analysis:', error);
      throw error;
    }
  }

  // Cohort analysis
  async getCohortAnalysis(cohortType: 'daily' | 'weekly' | 'monthly', startDate: Date, endDate: Date): Promise<any> {
    try {
      const cacheKey = `analytics:cohort:${cohortType}:${startDate.toISOString()}:${endDate.toISOString()}`;
      
      // Try to get from cache first
      const cachedCohort = await this.cacheService.get(cacheKey);
      if (cachedCohort) {
        return cachedCohort;
      }

      // This is a complex query that would typically involve multiple CTEs
      // For now, returning a simplified version
      const cohortData = await this.dbService.query(`
        SELECT 
          DATE_FORMAT(firstSeen, '%Y-%m-%d') as cohort,
          COUNT(DISTINCT userId) as cohortSize,
          AVG(CASE WHEN lastSeen >= DATE_ADD(firstSeen, INTERVAL 7 DAY) THEN 1 ELSE 0 END) as week1Retention,
          AVG(CASE WHEN lastSeen >= DATE_ADD(firstSeen, INTERVAL 30 DAY) THEN 1 ELSE 0 END) as month1Retention
        FROM (
          SELECT 
            userId,
            MIN(timestamp) as firstSeen,
            MAX(timestamp) as lastSeen
          FROM analytics_events
          WHERE timestamp BETWEEN ? AND ?
          GROUP BY userId
        ) as user_data
        GROUP BY DATE_FORMAT(firstSeen, '%Y-%m-%d')
        ORDER BY cohort
      `, [startDate, endDate]);

      // Cache for 1 hour
      await this.cacheService.set(cacheKey, cohortData, { ttl: 3600 });

      return cohortData;
    } catch (error) {
      this.logger.error('Failed to get cohort analysis:', error);
      throw error;
    }
  }

  // Data cleanup
  async cleanupOldData(daysToKeep: number = 90): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

      const result = await this.dbService.execute(
        'DELETE FROM analytics_events WHERE timestamp < ?',
        [cutoffDate]
      );

      const deletedCount = result.affectedRows || 0;
      
      this.logger.info('Analytics cleanup completed', { deletedCount, daysToKeep });
      
      return deletedCount;
    } catch (error) {
      this.logger.error('Failed to cleanup old analytics data:', error);
      throw error;
    }
  }

  // Export analytics data
  async exportData(startDate: Date, endDate: Date, format: 'json' | 'csv' = 'json'): Promise<any> {
    try {
      let dateFilter = '';
      const params: any[] = [];
      
      if (startDate && endDate) {
        dateFilter = 'WHERE timestamp BETWEEN ? AND ?';
        params.push(startDate, endDate);
      }

      const events = await this.dbService.query(
        `SELECT * FROM analytics_events ${dateFilter} ORDER BY timestamp`,
        params
      );

      if (format === 'csv') {
        // Convert to CSV format
        const headers = ['eventType', 'userId', 'sessionId', 'properties', 'timestamp', 'ip', 'userAgent', 'referrer'];
        const csvData = [
          headers.join(','),
          ...events.map(event => [
            event.eventType,
            event.userId || '',
            event.sessionId || '',
            JSON.stringify(event.properties || {}),
            event.timestamp.toISOString(),
            event.ip || '',
            event.userAgent || '',
            event.referrer || ''
          ].map(field => `"${field}"`).join(','))
        ].join('\n');

        return csvData;
      }

      return events;
    } catch (error) {
      this.logger.error('Failed to export analytics data:', error);
      throw error;
    }
  }
}

export default AnalyticsService;
