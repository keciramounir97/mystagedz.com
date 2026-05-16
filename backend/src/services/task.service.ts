import { createLogger } from 'winston';
import { DatabaseService } from './database.service';
import { CacheService } from './cache.service';
import Bull, { Job, JobOptions, Queue } from 'bull';

export interface TaskDefinition {
  id: string;
  name: string;
  handler: (job: Job) => Promise<any>;
  options?: JobOptions;
  retries?: number;
  priority?: number;
  concurrency?: number;
}

export interface TaskResult {
  id: string;
  taskId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  result?: any;
  error?: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  progress?: number;
  metadata?: Record<string, any>;
}

export interface TaskStats {
  total: number;
  pending: number;
  running: number;
  completed: number;
  failed: number;
  cancelled: number;
  avgProcessingTime: number;
  successRate: number;
}

export class TaskService {
  private dbService: DatabaseService;
  private cacheService: CacheService;
  private logger: createLogger.Logger;
  private queues: Map<string, Queue> = new Map();
  private taskDefinitions: Map<string, TaskDefinition> = new Map();

  constructor(
    dbService: DatabaseService,
    cacheService: CacheService,
    redisConfig?: any
  ) {
    this.dbService = dbService;
    this.cacheService = cacheService;
    this.logger = createLogger({
      level: 'info',
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString()
      }
    });

    if (redisConfig) {
      this.initializeQueues(redisConfig);
    }
  }

  private initializeQueues(redisConfig: any): void {
    // Create default queue
    const defaultQueue = new Bull('default tasks', {
      redis: redisConfig,
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 50,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000
        }
      }
    });

    this.queues.set('default', defaultQueue);
    this.setupQueueEventListeners(defaultQueue, 'default');
  }

  private setupQueueEventListeners(queue: Queue, queueName: string): void {
    queue.on('completed', async (job, result) => {
      await this.updateTaskResult(job.id, 'completed', result);
      this.logger.info('Task completed', { jobId: job.id, queueName });
    });

    queue.on('failed', async (job, err) => {
      await this.updateTaskResult(job.id, 'failed', undefined, err.message);
      this.logger.error('Task failed', { jobId: job.id, queueName, error: err.message });
    });

    queue.on('started', async (job) => {
      await this.updateTaskResult(job.id, 'running');
      this.logger.info('Task started', { jobId: job.id, queueName });
    });

    queue.on('progress', async (job, progress) => {
      await this.updateTaskProgress(job.id, progress);
    });

    queue.on('stalled', async (job) => {
      this.logger.warn('Task stalled', { jobId: job.id, queueName });
    });
  }

  // Task registration
  registerTask(taskDefinition: TaskDefinition): void {
    this.taskDefinitions.set(taskDefinition.id, taskDefinition);
    
    // Create dedicated queue if needed
    if (!this.queues.has(taskDefinition.id)) {
      const queue = new Bull(taskDefinition.id, {
        redis: {
          host: 'localhost',
          port: 6379
        },
        defaultJobOptions: {
          removeOnComplete: 100,
          removeOnFail: 50,
          attempts: taskDefinition.retries || 3,
          backoff: {
            type: 'exponential',
            delay: 2000
          }
        }
      });

      this.queues.set(taskDefinition.id, queue);
      this.setupQueueEventListeners(queue, taskDefinition.id);

      // Process tasks with the defined handler
      queue.process(taskDefinition.concurrency || 1, taskDefinition.handler);
    }

    this.logger.info('Task registered', { taskId: taskDefinition.id, taskName: taskDefinition.name });
  }

  // Task execution
  async executeTask(
    taskId: string,
    data: any,
    options: {
      priority?: number;
      delay?: number;
      attempts?: number;
      backoff?: any;
      queue?: string;
    } = {}
  ): Promise<string> {
    const taskDefinition = this.taskDefinitions.get(taskId);
    if (!taskDefinition) {
      throw new Error(`Task not found: ${taskId}`);
    }

    const queueName = options.queue || taskId;
    const queue = this.queues.get(queueName);
    
    if (!queue) {
      throw new Error(`Queue not found: ${queueName}`);
    }

    // Create task result record
    const resultId = await this.createTaskResult(taskId, data);

    // Add job to queue
    const job = await queue.add(
      taskDefinition.name,
      { ...data, resultId },
      {
        priority: options.priority || taskDefinition.priority,
        delay: options.delay,
        attempts: options.attempts || taskDefinition.retries,
        backoff: options.backoff
      }
    );

    this.logger.info('Task queued', { taskId, jobId: job.id, queueName });
    return job.id;
  }

  // Bulk task execution
  async executeBulkTasks(
    taskId: string,
    dataArray: any[],
    options: {
      priority?: number;
      delay?: number;
      attempts?: number;
      concurrency?: number;
    } = {}
  ): Promise<string[]> {
    const taskDefinition = this.taskDefinitions.get(taskId);
    if (!taskDefinition) {
      throw new Error(`Task not found: ${taskId}`);
    }

    const queue = this.queues.get(taskId);
    if (!queue) {
      throw new Error(`Queue not found: ${taskId}`);
    }

    const jobIds: string[] = [];

    for (const data of dataArray) {
      const resultId = await this.createTaskResult(taskId, data);
      const job = await queue.add(
        taskDefinition.name,
        { ...data, resultId },
        {
          priority: options.priority || taskDefinition.priority,
          delay: options.delay,
          attempts: options.attempts || taskDefinition.retries
        }
      );
      jobIds.push(job.id);
    }

    this.logger.info('Bulk tasks queued', { taskId, count: dataArray.length });
    return jobIds;
  }

  // Scheduled tasks
  async scheduleTask(
    taskId: string,
    cronExpression: string,
    data: any,
    options: {
      timezone?: string;
      repeat?: any;
    } = {}
  ): Promise<string> {
    const taskDefinition = this.taskDefinitions.get(taskId);
    if (!taskDefinition) {
      throw new Error(`Task not found: ${taskId}`);
    }

    const queue = this.queues.get(taskId);
    if (!queue) {
      throw new Error(`Queue not found: ${taskId}`);
    }

    const resultId = await this.createTaskResult(taskId, data);

    const job = await queue.add(
      taskDefinition.name,
      { ...data, resultId },
      {
        repeat: {
          cron: cronExpression,
          timezone: options.timezone || 'UTC',
          ...options.repeat
        }
      }
    );

    this.logger.info('Task scheduled', { taskId, cronExpression, jobId: job.id });
    return job.id;
  }

  // Task management
  async cancelTask(jobId: string, queueName?: string): Promise<boolean> {
    const queue = queueName ? this.queues.get(queueName) : this.findQueueByJobId(jobId);
    
    if (!queue) {
      return false;
    }

    try {
      const job = await queue.getJob(jobId);
      if (job) {
        await job.remove();
        await this.updateTaskResult(jobId, 'cancelled');
        this.logger.info('Task cancelled', { jobId });
        return true;
      }
    } catch (error) {
      this.logger.error('Failed to cancel task', { jobId, error });
    }

    return false;
  }

  async retryTask(jobId: string, queueName?: string): Promise<boolean> {
    const queue = queueName ? this.queues.get(queueName) : this.findQueueByJobId(jobId);
    
    if (!queue) {
      return false;
    }

    try {
      const job = await queue.getJob(jobId);
      if (job && (job.failed || job.finished)) {
        await job.retry();
        this.logger.info('Task retried', { jobId });
        return true;
      }
    } catch (error) {
      this.logger.error('Failed to retry task', { jobId, error });
    }

    return false;
  }

  // Task monitoring
  async getTaskStatus(jobId: string): Promise<TaskResult | null> {
    try {
      const result = await this.dbService.queryOne<TaskResult>(
        'SELECT * FROM task_results WHERE id = ?',
        [jobId]
      );
      return result;
    } catch (error) {
      this.logger.error('Failed to get task status', { jobId, error });
      return null;
    }
  }

  async getTaskStats(queueName?: string): Promise<TaskStats> {
    try {
      const queue = queueName ? this.queues.get(queueName) : this.queues.get('default');
      
      if (!queue) {
        throw new Error(`Queue not found: ${queueName || 'default'}`);
      }

      const [waiting, active, completed, failed, delayed] = await Promise.all([
        queue.getWaiting(),
        queue.getActive(),
        queue.getCompleted(),
        queue.getFailed(),
        queue.getDelayed()
      ]);

      const total = waiting.length + active.length + completed.length + failed.length + delayed.length;
      const successRate = total > 0 ? completed.length / total : 0;

      // Calculate average processing time
      const processingTimes = completed.map(job => {
        if (job.finishedOn && job.processedOn) {
          return job.finishedOn - job.processedOn;
        }
        return 0;
      });
      const avgProcessingTime = processingTimes.length > 0 
        ? processingTimes.reduce((a, b) => a + b, 0) / processingTimes.length 
        : 0;

      return {
        total,
        pending: waiting.length + delayed.length,
        running: active.length,
        completed: completed.length,
        failed: failed.length,
        cancelled: 0, // Would need to track separately
        avgProcessingTime,
        successRate
      };
    } catch (error) {
      this.logger.error('Failed to get task stats', { queueName, error });
      throw error;
    }
  }

  async getQueueStats(): Promise<Record<string, TaskStats>> {
    const stats: Record<string, TaskStats> = {};

    for (const [queueName, queue] of this.queues) {
      try {
        stats[queueName] = await this.getTaskStats(queueName);
      } catch (error) {
        this.logger.error('Failed to get queue stats', { queueName, error });
      }
    }

    return stats;
  }

  async getRecentTasks(limit: number = 50, queueName?: string): Promise<TaskResult[]> {
    try {
      let query = 'SELECT * FROM task_results';
      const params: any[] = [];

      if (queueName) {
        query += ' WHERE taskId = ?';
        params.push(queueName);
      }

      query += ' ORDER BY createdAt DESC LIMIT ?';
      params.push(limit);

      const results = await this.dbService.query<TaskResult>(query, params);
      return results;
    } catch (error) {
      this.logger.error('Failed to get recent tasks', { queueName, error });
      throw error;
    }
  }

  // Task cleanup
  async cleanupCompletedTasks(olderThanHours: number = 24): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setHours(cutoffDate.getHours() - olderThanHours);

      const result = await this.dbService.execute(
        'DELETE FROM task_results WHERE status IN (?, ?) AND completedAt < ?',
        ['completed', 'failed', cutoffDate]
      );

      const deletedCount = result.affectedRows || 0;
      
      this.logger.info('Task cleanup completed', { deletedCount, olderThanHours });
      
      return deletedCount;
    } catch (error) {
      this.logger.error('Failed to cleanup tasks', { error });
      throw error;
    }
  }

  async pauseQueue(queueName: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (queue) {
      await queue.pause();
      this.logger.info('Queue paused', { queueName });
    }
  }

  async resumeQueue(queueName: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (queue) {
      await queue.resume();
      this.logger.info('Queue resumed', { queueName });
    }
  }

  async clearQueue(queueName: string): Promise<void> {
    const queue = this.queues.get(queueName);
    if (queue) {
      await queue.clean(0, 'completed');
      await queue.clean(0, 'failed');
      this.logger.info('Queue cleared', { queueName });
    }
  }

  // Helper methods
  private async createTaskResult(taskId: string, data: any): Promise<string> {
    const resultId = `result_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
    
    await this.dbService.execute(
      'INSERT INTO task_results (id, taskId, status, createdAt, metadata) VALUES (?, ?, ?, ?, ?)',
      [resultId, taskId, 'pending', new Date(), JSON.stringify(data)]
    );

    return resultId;
  }

  private async updateTaskResult(
    jobId: string, 
    status: TaskResult['status'], 
    result?: any, 
    error?: string
  ): Promise<void> {
    const updates: string[] = ['status = ?'];
    const params: any[] = [status];

    if (status === 'running') {
      updates.push('startedAt = ?');
      params.push(new Date());
    } else if (status === 'completed' || status === 'failed' || status === 'cancelled') {
      updates.push('completedAt = ?');
      params.push(new Date());
      
      if (result) {
        updates.push('result = ?');
        params.push(JSON.stringify(result));
      }
      
      if (error) {
        updates.push('error = ?');
        params.push(error);
      }
    }

    params.push(jobId);

    await this.dbService.execute(
      `UPDATE task_results SET ${updates.join(', ')} WHERE id = ?`,
      params
    );
  }

  private async updateTaskProgress(jobId: string, progress: number): Promise<void> {
    await this.dbService.execute(
      'UPDATE task_results SET progress = ? WHERE id = ?',
      [progress, jobId]
    );
  }

  private findQueueByJobId(jobId: string): Queue | undefined {
    for (const queue of this.queues.values()) {
      const job = queue.getJob(jobId);
      if (job) {
        return queue;
      }
    }
    return undefined;
  }

  // Health check
  async healthCheck(): Promise<{
    healthy: boolean;
    queues: Record<string, { status: string; jobs: number }>;
    totalJobs: number;
  }> {
    const queueStatus: Record<string, { status: string; jobs: number }> = {};
    let totalJobs = 0;

    for (const [queueName, queue] of this.queues) {
      try {
        const waiting = await queue.getWaiting();
        const active = await queue.getActive();
        const jobs = waiting.length + active.length;
        
        queueStatus[queueName] = {
          status: 'active',
          jobs
        };
        
        totalJobs += jobs;
      } catch (error) {
        queueStatus[queueName] = {
          status: 'error',
          jobs: 0
        };
      }
    }

    return {
      healthy: Object.values(queueStatus).some(q => q.status === 'active'),
      queues: queueStatus,
      totalJobs
    };
  }

  // Shutdown
  async shutdown(): Promise<void> {
    this.logger.info('Shutting down task service...');
    
    for (const [queueName, queue] of this.queues) {
      try {
        await queue.close();
        this.logger.info('Queue closed', { queueName });
      } catch (error) {
        this.logger.error('Failed to close queue', { queueName, error });
      }
    }

    this.queues.clear();
    this.taskDefinitions.clear();
  }

  // Built-in task handlers
  static createEmailHandler(emailService: any) {
    return async (job: Job) => {
      const { to, subject, text, html } = job.data;
      await emailService.sendMail({ to, subject, text, html });
      return { sent: true, to };
    };
  }

  static createReportHandler(reportService: any) {
    return async (job: Job) => {
      const { reportType, filters, format } = job.data;
      const report = await reportService.generate(reportType, filters, format);
      return { reportId: report.id, url: report.url };
    };
  }

  static createDataProcessingHandler(dataService: any) {
    return async (job: Job) => {
      const { operation, data, options } = job.data;
      const result = await dataService.process(operation, data, options);
      return { processed: true, result };
    };
  }

  static createCacheWarmupHandler(cacheService: any) {
    return async (job: Job) => {
      const { keys, values } = job.data;
      for (let i = 0; i < keys.length; i++) {
        await cacheService.set(keys[i], values[i]);
      }
      return { warmed: keys.length };
    };
  }
}

export default TaskService;
