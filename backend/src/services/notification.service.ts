import { createLogger } from 'winston';
import { DatabaseService } from './database.service';
import { CacheService } from './cache.service';
import { WebSocketService } from './websocket.service';
import nodemailer from 'nodemailer';

export interface Notification {
  id: string;
  userId: number;
  type: 'info' | 'success' | 'warning' | 'error' | 'system';
  title: string;
  message: string;
  data?: Record<string, any>;
  isRead: boolean;
  createdAt: Date;
  readAt?: Date;
  expiresAt?: Date;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  category?: string;
  actionUrl?: string;
  actionText?: string;
}

export interface NotificationTemplate {
  id: string;
  name: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'system';
  title: string;
  message: string;
  variables: string[];
  priority: 'low' | 'medium' | 'high' | 'urgent';
  category?: string;
}

export interface NotificationPreferences {
  userId: number;
  emailEnabled: boolean;
  pushEnabled: boolean;
  inAppEnabled: boolean;
  categories: Record<string, boolean>;
  quietHours: {
    enabled: boolean;
    startTime: string; // HH:mm
    endTime: string;   // HH:mm
    timezone: string;
  };
  frequency: 'immediate' | 'hourly' | 'daily' | 'weekly';
}

export class NotificationService {
  private dbService: DatabaseService;
  private cacheService: CacheService;
  private wsService: WebSocketService;
  private logger: createLogger.Logger;
  private emailTransporter: nodemailer.Transporter;

  constructor(
    dbService: DatabaseService,
    cacheService: CacheService,
    wsService: WebSocketService,
    emailConfig?: any
  ) {
    this.dbService = dbService;
    this.cacheService = cacheService;
    this.wsService = wsService;
    this.logger = createLogger({
      level: 'info',
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString()
      }
    });

    // Initialize email transporter
    if (emailConfig) {
      this.emailTransporter = nodemailer.createTransporter(emailConfig);
    }
  }

  // Create notification
  async createNotification(
    userId: number,
    type: Notification['type'],
    title: string,
    message: string,
    options: Partial<Notification> = {}
  ): Promise<Notification> {
    try {
      const notification: Notification = {
        id: this.generateNotificationId(),
        userId,
        type,
        title,
        message,
        data: options.data,
        isRead: false,
        createdAt: new Date(),
        expiresAt: options.expiresAt,
        priority: options.priority || 'medium',
        category: options.category,
        actionUrl: options.actionUrl,
        actionText: options.actionText
      };

      // Store in database
      await this.dbService.execute(
        `INSERT INTO notifications (
          id, userId, type, title, message, data, isRead, createdAt, 
          expiresAt, priority, category, actionUrl, actionText
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          notification.id,
          notification.userId,
          notification.type,
          notification.title,
          notification.message,
          JSON.stringify(notification.data || {}),
          notification.isRead,
          notification.createdAt,
          notification.expiresAt,
          notification.priority,
          notification.category,
          notification.actionUrl,
          notification.actionText
        ]
      );

      // Get user preferences
      const preferences = await this.getUserPreferences(userId);

      // Send real-time notification if enabled
      if (preferences.inAppEnabled && this.isWithinQuietHours(preferences)) {
        await this.sendRealtimeNotification(notification, preferences);
      }

      // Send email notification if enabled
      if (preferences.emailEnabled && this.isWithinQuietHours(preferences)) {
        await this.sendEmailNotification(notification, preferences);
      }

      // Update cache
      await this.updateNotificationCache(userId);

      this.logger.info('Notification created', {
        notificationId: notification.id,
        userId,
        type,
        priority: notification.priority
      });

      return notification;
    } catch (error) {
      this.logger.error('Failed to create notification:', error);
      throw error;
    }
  }

  // Create notification from template
  async createFromTemplate(
    userId: number,
    templateId: string,
    variables: Record<string, any>,
    options: Partial<Notification> = {}
  ): Promise<Notification> {
    try {
      const template = await this.getTemplate(templateId);
      if (!template) {
        throw new Error(`Template not found: ${templateId}`);
      }

      // Replace variables in title and message
      const title = this.replaceVariables(template.title, variables);
      const message = this.replaceVariables(template.message, variables);

      return await this.createNotification(
        userId,
        template.type,
        title,
        message,
        {
          ...options,
          priority: options.priority || template.priority,
          category: options.category || template.category
        }
      );
    } catch (error) {
      this.logger.error('Failed to create notification from template:', error);
      throw error;
    }
  }

  // Create bulk notifications
  async createBulkNotifications(
    notifications: Array<{
      userId: number;
      type: Notification['type'];
      title: string;
      message: string;
      options?: Partial<Notification>;
    }>
  ): Promise<Notification[]> {
    try {
      const createdNotifications: Notification[] = [];

      for (const notifData of notifications) {
        const notification = await this.createNotification(
          notifData.userId,
          notifData.type,
          notifData.title,
          notifData.message,
          notifData.options
        );
        createdNotifications.push(notification);
      }

      this.logger.info('Bulk notifications created', {
        count: notifications.length
      });

      return createdNotifications;
    } catch (error) {
      this.logger.error('Failed to create bulk notifications:', error);
      throw error;
    }
  }

  // Get user notifications
  async getUserNotifications(
    userId: number,
    options: {
      page?: number;
      limit?: number;
      unreadOnly?: boolean;
      type?: Notification['type'];
      category?: string;
      priority?: Notification['priority'];
    } = {}
  ): Promise<{
    notifications: Notification[];
    total: number;
    unreadCount: number;
  }> {
    try {
      const cacheKey = `notifications:user:${userId}:${JSON.stringify(options)}`;
      
      // Try to get from cache first
      const cached = await this.cacheService.get(cacheKey);
      if (cached) {
        return cached;
      }

      const page = options.page || 1;
      const limit = options.limit || 20;
      const offset = (page - 1) * limit;

      let whereClause = 'WHERE userId = ?';
      const params: any[] = [userId];

      if (options.unreadOnly) {
        whereClause += ' AND isRead = ?';
        params.push(false);
      }

      if (options.type) {
        whereClause += ' AND type = ?';
        params.push(options.type);
      }

      if (options.category) {
        whereClause += ' AND category = ?';
        params.push(options.category);
      }

      if (options.priority) {
        whereClause += ' AND priority = ?';
        params.push(options.priority);
      }

      // Get notifications
      const notificationsResult = await this.dbService.query(
        `SELECT * FROM notifications ${whereClause} 
         ORDER BY createdAt DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      // Get total count
      const totalResult = await this.dbService.queryOne<{ total: number }>(
        `SELECT COUNT(*) as total FROM notifications ${whereClause}`,
        params
      );

      // Get unread count
      const unreadResult = await this.dbService.queryOne<{ unread: number }>(
        'SELECT COUNT(*) as unread FROM notifications WHERE userId = ? AND isRead = ?',
        [userId, false]
      );

      const notifications = notificationsResult.map(this.mapRowToNotification);
      const total = totalResult?.total || 0;
      const unreadCount = unreadResult?.unread || 0;

      const result = { notifications, total, unreadCount };

      // Cache for 30 seconds
      await this.cacheService.set(cacheKey, result, { ttl: 30 });

      return result;
    } catch (error) {
      this.logger.error('Failed to get user notifications:', error);
      throw error;
    }
  }

  // Mark notification as read
  async markAsRead(notificationId: string, userId: number): Promise<void> {
    try {
      await this.dbService.execute(
        'UPDATE notifications SET isRead = ?, readAt = ? WHERE id = ? AND userId = ?',
        [true, new Date(), notificationId, userId]
      );

      // Update cache
      await this.updateNotificationCache(userId);

      this.logger.info('Notification marked as read', { notificationId, userId });
    } catch (error) {
      this.logger.error('Failed to mark notification as read:', error);
      throw error;
    }
  }

  // Mark all notifications as read
  async markAllAsRead(userId: number): Promise<void> {
    try {
      await this.dbService.execute(
        'UPDATE notifications SET isRead = ?, readAt = ? WHERE userId = ? AND isRead = ?',
        [true, new Date(), userId, false]
      );

      // Update cache
      await this.updateNotificationCache(userId);

      this.logger.info('All notifications marked as read', { userId });
    } catch (error) {
      this.logger.error('Failed to mark all notifications as read:', error);
      throw error;
    }
  }

  // Delete notification
  async deleteNotification(notificationId: string, userId: number): Promise<void> {
    try {
      await this.dbService.execute(
        'DELETE FROM notifications WHERE id = ? AND userId = ?',
        [notificationId, userId]
      );

      // Update cache
      await this.updateNotificationCache(userId);

      this.logger.info('Notification deleted', { notificationId, userId });
    } catch (error) {
      this.logger.error('Failed to delete notification:', error);
      throw error;
    }
  }

  // Get user preferences
  async getUserPreferences(userId: number): Promise<NotificationPreferences> {
    try {
      const cacheKey = `notification:preferences:${userId}`;
      
      // Try to get from cache first
      const cached = await this.cacheService.get<NotificationPreferences>(cacheKey);
      if (cached) {
        return cached;
      }

      const result = await this.dbService.queryOne<NotificationPreferences>(
        'SELECT * FROM notification_preferences WHERE userId = ?',
        [userId]
      );

      if (!result) {
        // Create default preferences
        const defaultPrefs: NotificationPreferences = {
          userId,
          emailEnabled: true,
          pushEnabled: true,
          inAppEnabled: true,
          categories: {},
          quietHours: {
            enabled: false,
            startTime: '22:00',
            endTime: '08:00',
            timezone: 'UTC'
          },
          frequency: 'immediate'
        };

        await this.dbService.execute(
          `INSERT INTO notification_preferences (
            userId, emailEnabled, pushEnabled, inAppEnabled, categories,
            quietHoursEnabled, quietHoursStartTime, quietHoursEndTime, quietHoursTimezone, frequency
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            defaultPrefs.userId,
            defaultPrefs.emailEnabled,
            defaultPrefs.pushEnabled,
            defaultPrefs.inAppEnabled,
            JSON.stringify(defaultPrefs.categories),
            defaultPrefs.quietHours.enabled,
            defaultPrefs.quietHours.startTime,
            defaultPrefs.quietHours.endTime,
            defaultPrefs.quietHours.timezone,
            defaultPrefs.frequency
          ]
        );

        return defaultPrefs;
      }

      // Parse JSON fields
      const preferences: NotificationPreferences = {
        ...result,
        categories: JSON.parse(result.categories as any),
        quietHours: {
          enabled: result.quietHoursEnabled,
          startTime: result.quietHoursStartTime,
          endTime: result.quietHoursEndTime,
          timezone: result.quietHoursTimezone
        }
      };

      // Cache for 5 minutes
      await this.cacheService.set(cacheKey, preferences, { ttl: 300 });

      return preferences;
    } catch (error) {
      this.logger.error('Failed to get user preferences:', error);
      throw error;
    }
  }

  // Update user preferences
  async updatePreferences(userId: number, preferences: Partial<NotificationPreferences>): Promise<void> {
    try {
      const currentPrefs = await this.getUserPreferences(userId);
      const updatedPrefs = { ...currentPrefs, ...preferences };

      await this.dbService.execute(
        `UPDATE notification_preferences SET 
         emailEnabled = ?, pushEnabled = ?, inAppEnabled = ?, categories = ?,
         quietHoursEnabled = ?, quietHoursStartTime = ?, quietHoursEndTime = ?, 
         quietHoursTimezone = ?, frequency = ? WHERE userId = ?`,
        [
          updatedPrefs.emailEnabled,
          updatedPrefs.pushEnabled,
          updatedPrefs.inAppEnabled,
          JSON.stringify(updatedPrefs.categories),
          updatedPrefs.quietHours.enabled,
          updatedPrefs.quietHours.startTime,
          updatedPrefs.quietHours.endTime,
          updatedPrefs.quietHours.timezone,
          updatedPrefs.frequency,
          userId
        ]
      );

      // Update cache
      const cacheKey = `notification:preferences:${userId}`;
      await this.cacheService.set(cacheKey, updatedPrefs, { ttl: 300 });

      this.logger.info('User preferences updated', { userId });
    } catch (error) {
      this.logger.error('Failed to update user preferences:', error);
      throw error;
    }
  }

  // Template management
  async createTemplate(template: Omit<NotificationTemplate, 'id'>): Promise<NotificationTemplate> {
    try {
      const newTemplate: NotificationTemplate = {
        ...template,
        id: this.generateTemplateId()
      };

      await this.dbService.execute(
        'INSERT INTO notification_templates (id, name, type, title, message, variables, priority, category) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          newTemplate.id,
          newTemplate.name,
          newTemplate.type,
          newTemplate.title,
          newTemplate.message,
          JSON.stringify(newTemplate.variables),
          newTemplate.priority,
          newTemplate.category
        ]
      );

      return newTemplate;
    } catch (error) {
      this.logger.error('Failed to create template:', error);
      throw error;
    }
  }

  async getTemplate(templateId: string): Promise<NotificationTemplate | null> {
    try {
      const result = await this.dbService.queryOne<NotificationTemplate>(
        'SELECT * FROM notification_templates WHERE id = ?',
        [templateId]
      );

      if (!result) return null;

      return {
        ...result,
        variables: JSON.parse(result.variables as any)
      };
    } catch (error) {
      this.logger.error('Failed to get template:', error);
      throw error;
    }
  }

  // Helper methods
  private generateNotificationId(): string {
    return `notif_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
  }

  private generateTemplateId(): string {
    return `tpl_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
  }

  private replaceVariables(template: string, variables: Record<string, any>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return variables[key] !== undefined ? String(variables[key]) : match;
    });
  }

  private mapRowToNotification(row: any): Notification {
    return {
      id: row.id,
      userId: row.userId,
      type: row.type,
      title: row.title,
      message: row.message,
      data: row.data ? JSON.parse(row.data) : undefined,
      isRead: Boolean(row.isRead),
      createdAt: row.createdAt,
      readAt: row.readAt,
      expiresAt: row.expiresAt,
      priority: row.priority,
      category: row.category,
      actionUrl: row.actionUrl,
      actionText: row.actionText
    };
  }

  private async updateNotificationCache(userId: number): Promise<void> {
    // Invalidate all notification caches for this user
    const pattern = `notifications:user:${userId}:*`;
    await this.cacheService.invalidateByPattern(pattern);
  }

  private isWithinQuietHours(preferences: NotificationPreferences): boolean {
    if (!preferences.quietHours.enabled) return true;

    const now = new Date();
    const currentTime = now.toTimeString().slice(0, 5); // HH:mm

    return currentTime >= preferences.quietHours.endTime || 
           currentTime <= preferences.quietHours.startTime;
  }

  private async sendRealtimeNotification(notification: Notification, preferences: NotificationPreferences): Promise<void> {
    try {
      await this.wsService.sendToUser(notification.userId, {
        type: 'notification',
        data: notification
      });
    } catch (error) {
      this.logger.error('Failed to send real-time notification:', error);
    }
  }

  private async sendEmailNotification(notification: Notification, preferences: NotificationPreferences): Promise<void> {
    if (!this.emailTransporter) return;

    try {
      // Get user email
      const user = await this.dbService.queryOne<{ email: string }>(
        'SELECT email FROM users WHERE id = ?',
        [notification.userId]
      );

      if (!user) return;

      await this.emailTransporter.sendMail({
        to: user.email,
        subject: notification.title,
        text: notification.message,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #333; margin-bottom: 20px;">${notification.title}</h2>
            <p style="color: #666; line-height: 1.6;">${notification.message}</p>
            ${notification.actionUrl ? `
              <div style="margin-top: 20px;">
                <a href="${notification.actionUrl}" style="
                  background-color: #007bff;
                  color: white;
                  padding: 10px 20px;
                  text-decoration: none;
                  border-radius: 5px;
                  display: inline-block;
                ">${notification.actionText || 'View Details'}</a>
              </div>
            ` : ''}
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;">
            <p style="color: #999; font-size: 12px;">
              This is an automated notification. You can manage your notification preferences in your account settings.
            </p>
          </div>
        `
      });

      this.logger.info('Email notification sent', {
        notificationId: notification.id,
        userId: notification.userId
      });
    } catch (error) {
      this.logger.error('Failed to send email notification:', error);
    }
  }

  // Cleanup expired notifications
  async cleanupExpiredNotifications(): Promise<number> {
    try {
      const result = await this.dbService.execute(
        'DELETE FROM notifications WHERE expiresAt < ?',
        [new Date()]
      );

      const deletedCount = result.affectedRows || 0;
      
      this.logger.info('Expired notifications cleaned up', { deletedCount });
      
      return deletedCount;
    } catch (error) {
      this.logger.error('Failed to cleanup expired notifications:', error);
      throw error;
    }
  }

  // Get notification statistics
  async getNotificationStats(userId?: number): Promise<{
    total: number;
    unread: number;
    byType: Record<string, number>;
    byPriority: Record<string, number>;
    byCategory: Record<string, number>;
  }> {
    try {
      let whereClause = userId ? 'WHERE userId = ?' : '';
      const params = userId ? [userId] : [];

      const [totalResult, unreadResult, typeResult, priorityResult, categoryResult] = await Promise.all([
        this.dbService.queryOne<{ total: number }>(
          `SELECT COUNT(*) as total FROM notifications ${whereClause}`,
          params
        ),
        this.dbService.queryOne<{ unread: number }>(
          `SELECT COUNT(*) as unread FROM notifications ${whereClause} AND isRead = ?`,
          [...params, false]
        ),
        this.dbService.query<{ type: string; count: number }>(
          `SELECT type, COUNT(*) as count FROM notifications ${whereClause} GROUP BY type`,
          params
        ),
        this.dbService.query<{ priority: string; count: number }>(
          `SELECT priority, COUNT(*) as count FROM notifications ${whereClause} GROUP BY priority`,
          params
        ),
        this.dbService.query<{ category: string; count: number }>(
          `SELECT category, COUNT(*) as count FROM notifications ${whereClause} WHERE category IS NOT NULL GROUP BY category`,
          params
        )
      ]);

      return {
        total: totalResult?.total || 0,
        unread: unreadResult?.unread || 0,
        byType: typeResult.reduce((acc, row) => ({ ...acc, [row.type]: row.count }), {}),
        byPriority: priorityResult.reduce((acc, row) => ({ ...acc, [row.priority]: row.count }), {}),
        byCategory: categoryResult.reduce((acc, row) => ({ ...acc, [row.category]: row.count }), {})
      };
    } catch (error) {
      this.logger.error('Failed to get notification stats:', error);
      throw error;
    }
  }
}

export default NotificationService;
