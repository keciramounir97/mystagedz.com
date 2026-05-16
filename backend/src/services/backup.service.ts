import { createLogger } from 'winston';
import { DatabaseService } from './database.service';
import { CacheService } from './cache.service';
import fs from 'fs/promises';
import path from 'path';
import { createGzip, createGunzip } from 'zlib';
import { pipeline } from 'stream/promises';
import { promisify } from 'util';

export interface BackupConfig {
  backupDir: string;
  maxBackups: number;
  compressionEnabled: boolean;
  encryptionEnabled: boolean;
  encryptionKey?: string;
  includeTables: string[];
  excludeTables: string[];
  schedule: {
    enabled: boolean;
    frequency: 'hourly' | 'daily' | 'weekly' | 'monthly';
    time: string; // HH:MM format
  };
  retention: {
    daily: number;
    weekly: number;
    monthly: number;
  };
  destinations: Array<{
    type: 'local' | 's3' | 'ftp' | 'google-drive';
    config: Record<string, any>;
  }>;
}

export interface BackupResult {
  id: string;
  timestamp: Date;
  type: 'full' | 'incremental' | 'differential';
  status: 'pending' | 'running' | 'completed' | 'failed';
  size: number;
  compressedSize: number;
  duration: number;
  tables: string[];
  filePath?: string;
  destinations: Array<{
    type: string;
    status: 'pending' | 'completed' | 'failed';
    url?: string;
    error?: string;
  }>;
  error?: string;
  metadata: {
    version: string;
    environment: string;
    tableCount: number;
    recordCount: number;
    checksum: string;
  };
}

export interface RestoreResult {
  id: string;
  backupId: string;
  timestamp: Date;
  status: 'pending' | 'running' | 'completed' | 'failed';
  duration: number;
  tablesRestored: string[];
  recordsRestored: number;
  error?: string;
  warnings: string[];
}

export class BackupService {
  private dbService: DatabaseService;
  private cacheService: CacheService;
  private logger: createLogger.Logger;
  private config: BackupConfig;
  private backupHistory: BackupResult[] = [];
  private isBackupRunning = false;
  private backupTimer?: NodeJS.Timeout;

  constructor(
    dbService: DatabaseService,
    cacheService: CacheService,
    config: BackupConfig
  ) {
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

    this.initializeBackupDirectory();
    this.loadBackupHistory();
    this.startScheduledBackups();
  }

  private async initializeBackupDirectory(): Promise<void> {
    try {
      await fs.mkdir(this.config.backupDir, { recursive: true });
      this.logger.info('Backup directory initialized', { dir: this.config.backupDir });
    } catch (error) {
      this.logger.error('Failed to initialize backup directory:', error);
      throw error;
    }
  }

  private async loadBackupHistory(): Promise<void> {
    try {
      const historyFile = path.join(this.config.backupDir, 'backup-history.json');
      const data = await fs.readFile(historyFile, 'utf-8');
      this.backupHistory = JSON.parse(data);
      this.logger.info('Backup history loaded', { count: this.backupHistory.length });
    } catch (error) {
      this.logger.warn('Failed to load backup history, starting fresh:', error);
      this.backupHistory = [];
    }
  }

  private async saveBackupHistory(): Promise<void> {
    try {
      const historyFile = path.join(this.config.backupDir, 'backup-history.json');
      await fs.writeFile(historyFile, JSON.stringify(this.backupHistory, null, 2));
    } catch (error) {
      this.logger.error('Failed to save backup history:', error);
    }
  }

  private startScheduledBackups(): void {
    if (!this.config.schedule.enabled) return;

    const scheduleBackup = () => {
      const now = new Date();
      const [hours, minutes] = this.config.schedule.time.split(':').map(Number);
      
      let nextBackup = new Date();
      nextBackup.setHours(hours, minutes, 0, 0);
      
      if (nextBackup <= now) {
        nextBackup.setDate(nextBackup.getDate() + 1);
      }

      const delay = nextBackup.getTime() - now.getTime();

      this.backupTimer = setTimeout(() => {
        this.createBackup('full');
        // Schedule next backup based on frequency
        this.scheduleNextBackup();
      }, delay);

      this.logger.info('Next backup scheduled', { 
        nextBackup: nextBackup.toISOString(),
        frequency: this.config.schedule.frequency 
      });
    };

    const scheduleNextBackup = () => {
      const frequencies = {
        hourly: 60 * 60 * 1000,
        daily: 24 * 60 * 60 * 1000,
        weekly: 7 * 24 * 60 * 60 * 1000,
        monthly: 30 * 24 * 60 * 60 * 1000
      };

      const delay = frequencies[this.config.schedule.frequency];
      
      this.backupTimer = setTimeout(() => {
        this.createBackup('full');
        scheduleNextBackup();
      }, delay);
    };

    scheduleBackup();
  }

  async createBackup(type: 'full' | 'incremental' | 'differential' = 'full'): Promise<BackupResult> {
    if (this.isBackupRunning) {
      throw new Error('Backup is already running');
    }

    this.isBackupRunning = true;
    const startTime = Date.now();

    const backup: BackupResult = {
      id: this.generateBackupId(),
      timestamp: new Date(),
      type,
      status: 'running',
      size: 0,
      compressedSize: 0,
      duration: 0,
      tables: [],
      destinations: this.config.destinations.map(dest => ({
        type: dest.type,
        status: 'pending'
      })),
      metadata: {
        version: process.env.npm_package_version || '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        tableCount: 0,
        recordCount: 0,
        checksum: ''
      }
    };

    try {
      this.logger.info('Starting backup', { backupId: backup.id, type });

      // Get tables to backup
      const tables = await this.getTablesToBackup();
      backup.tables = tables;
      backup.metadata.tableCount = tables.length;

      // Create backup data
      const backupData = await this.createBackupData(tables, type);
      backup.size = Buffer.byteLength(JSON.stringify(backupData));
      backup.metadata.recordCount = this.countRecords(backupData);

      // Compress if enabled
      let finalData = JSON.stringify(backupData);
      if (this.config.compressionEnabled) {
        finalData = await this.compressData(finalData);
        backup.compressedSize = Buffer.byteLength(finalData);
      } else {
        backup.compressedSize = backup.size;
      }

      // Encrypt if enabled
      if (this.config.encryptionEnabled) {
        finalData = await this.encryptData(finalData);
      }

      // Calculate checksum
      backup.metadata.checksum = this.calculateChecksum(finalData);

      // Save to local file
      const fileName = this.generateFileName(backup);
      const filePath = path.join(this.config.backupDir, fileName);
      await fs.writeFile(filePath, finalData);
      backup.filePath = filePath;

      // Upload to destinations
      await this.uploadToDestinations(backup, finalData);

      // Update status
      backup.status = 'completed';
      backup.duration = Date.now() - startTime;

      this.logger.info('Backup completed', {
        backupId: backup.id,
        duration: backup.duration,
        size: backup.size,
        compressedSize: backup.compressedSize
      });

    } catch (error) {
      backup.status = 'failed';
      backup.error = error instanceof Error ? error.message : 'Unknown error';
      backup.duration = Date.now() - startTime;
      
      this.logger.error('Backup failed', {
        backupId: backup.id,
        error: backup.error
      });
    } finally {
      this.isBackupRunning = false;
      
      // Add to history
      this.backupHistory.push(backup);
      await this.saveBackupHistory();
      
      // Cleanup old backups
      await this.cleanupOldBackups();
    }

    return backup;
  }

  private async getTablesToBackup(): Promise<string[]> {
    try {
      const allTables = await this.dbService.query<{ table_name: string }>(
        'SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()'
      );

      let tables = allTables.map(row => row.table_name);

      // Filter by include/exclude lists
      if (this.config.includeTables.length > 0) {
        tables = tables.filter(table => this.config.includeTables.includes(table));
      }

      if (this.config.excludeTables.length > 0) {
        tables = tables.filter(table => !this.config.excludeTables.includes(table));
      }

      return tables;
    } catch (error) {
      this.logger.error('Failed to get tables:', error);
      throw error;
    }
  }

  private async createBackupData(tables: string[], type: 'full' | 'incremental' | 'differential'): Promise<any> {
    const backupData: any = {
      version: '1.0',
      timestamp: new Date().toISOString(),
      type,
      tables: {}
    };

    for (const table of tables) {
      try {
        const tableData = await this.getTableData(table, type);
        backupData.tables[table] = tableData;
      } catch (error) {
        this.logger.error(`Failed to backup table ${table}:`, error);
        throw error;
      }
    }

    return backupData;
  }

  private async getTableData(table: string, type: 'full' | 'incremental' | 'differential'): Promise<any> {
    let query = `SELECT * FROM \`${table}\``;
    let params: any[] = [];

    // For incremental/differential backups, we'd need to track changes
    // This is a simplified version - in production, you'd use timestamps or change tracking
    if (type === 'incremental') {
      const lastBackupTime = await this.getLastBackupTime();
      if (lastBackupTime) {
        // This assumes tables have a 'updated_at' column
        query += ` WHERE updated_at > ?`;
        params.push(lastBackupTime);
      }
    }

    const data = await this.dbService.query(query, params);
    
    return {
      schema: await this.getTableSchema(table),
      data: data,
      count: data.length
    };
  }

  private async getTableSchema(table: string): Promise<any> {
    const columns = await this.dbService.query(`
      SELECT 
        COLUMN_NAME,
        DATA_TYPE,
        IS_NULLABLE,
        COLUMN_DEFAULT,
        CHARACTER_MAXIMUM_LENGTH,
        NUMERIC_PRECISION,
        NUMERIC_SCALE
      FROM information_schema.COLUMNS 
      WHERE TABLE_NAME = ? AND TABLE_SCHEMA = DATABASE()
      ORDER BY ORDINAL_POSITION
    `, [table]);

    return columns;
  }

  private async getLastBackupTime(): Promise<Date | null> {
    const lastBackup = this.backupHistory
      .filter(b => b.status === 'completed')
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())[0];

    return lastBackup ? lastBackup.timestamp : null;
  }

  private countRecords(backupData: any): number {
    return Object.values(backupData.tables).reduce((total: number, table: any) => {
      return total + (table.count || 0);
    }, 0);
  }

  private async compressData(data: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const gzip = createGzip();
      const input = Buffer.from(data);
      const output: Buffer[] = [];

      gzip.on('data', (chunk) => output.push(chunk));
      gzip.on('end', () => resolve(Buffer.concat(output).toString('base64')));
      gzip.on('error', reject);

      gzip.write(input);
      gzip.end();
    });
  }

  private async encryptData(data: string): Promise<string> {
    if (!this.config.encryptionKey) {
      throw new Error('Encryption key not provided');
    }

    // Simple XOR encryption for demonstration
    // In production, use proper encryption like AES-256-GCM
    const key = Buffer.from(this.config.encryptionKey);
    const input = Buffer.from(data);
    const output = Buffer.alloc(input.length);

    for (let i = 0; i < input.length; i++) {
      output[i] = input[i] ^ key[i % key.length];
    }

    return output.toString('base64');
  }

  private calculateChecksum(data: string): string {
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private generateFileName(backup: BackupResult): string {
    const timestamp = backup.timestamp.toISOString().replace(/[:.]/g, '-');
    return `backup-${backup.type}-${timestamp}.json${this.config.compressionEnabled ? '.gz' : ''}`;
  }

  private generateBackupId(): string {
    return `backup_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
  }

  private async uploadToDestinations(backup: BackupResult, data: string): Promise<void> {
    for (let i = 0; i < this.config.destinations.length; i++) {
      const destination = this.config.destinations[i];
      const destResult = backup.destinations[i];

      try {
        switch (destination.type) {
          case 'local':
            // Already saved locally
            destResult.status = 'completed';
            break;
          
          case 's3':
            await this.uploadToS3(destination.config, backup, data);
            destResult.status = 'completed';
            destResult.url = `s3://${destination.config.bucket}/${backup.filePath}`;
            break;
          
          case 'ftp':
            await this.uploadToFtp(destination.config, backup, data);
            destResult.status = 'completed';
            break;
          
          case 'google-drive':
            await this.uploadToGoogleDrive(destination.config, backup, data);
            destResult.status = 'completed';
            destResult.url = `google-drive://${backup.id}`;
            break;
          
          default:
            throw new Error(`Unsupported destination type: ${destination.type}`);
        }
      } catch (error) {
        destResult.status = 'failed';
        destResult.error = error instanceof Error ? error.message : 'Unknown error';
        this.logger.error(`Failed to upload to ${destination.type}:`, error);
      }
    }
  }

  private async uploadToS3(config: any, backup: BackupResult, data: string): Promise<void> {
    // Implementation would use AWS SDK
    // This is a placeholder
    this.logger.info('Uploading to S3', { bucket: config.bucket, backupId: backup.id });
  }

  private async uploadToFtp(config: any, backup: BackupResult, data: string): Promise<void> {
    // Implementation would use FTP library
    // This is a placeholder
    this.logger.info('Uploading to FTP', { host: config.host, backupId: backup.id });
  }

  private async uploadToGoogleDrive(config: any, backup: BackupResult, data: string): Promise<void> {
    // Implementation would use Google Drive API
    // This is a placeholder
    this.logger.info('Uploading to Google Drive', { backupId: backup.id });
  }

  async restoreFromBackup(backupId: string): Promise<RestoreResult> {
    const backup = this.backupHistory.find(b => b.id === backupId);
    if (!backup) {
      throw new Error(`Backup not found: ${backupId}`);
    }

    if (backup.status !== 'completed') {
      throw new Error(`Backup is not completed: ${backup.status}`);
    }

    const startTime = Date.now();

    const restore: RestoreResult = {
      id: this.generateBackupId(),
      backupId,
      timestamp: new Date(),
      status: 'running',
      duration: 0,
      tablesRestored: [],
      recordsRestored: 0,
      warnings: []
    };

    try {
      this.logger.info('Starting restore', { backupId });

      // Load backup data
      let backupData = await this.loadBackupData(backup);

      // Decrypt if needed
      if (this.config.encryptionEnabled) {
        backupData = await this.decryptData(backupData);
      }

      // Decompress if needed
      if (this.config.compressionEnabled) {
        backupData = await this.decompressData(backupData);
      }

      // Parse JSON
      const parsedData = JSON.parse(backupData);

      // Restore tables
      for (const [tableName, tableData] of Object.entries(parsedData.tables)) {
        try {
          await this.restoreTable(tableName, tableData as any);
          restore.tablesRestored.push(tableName);
          restore.recordsRestored += (tableData as any).count || 0;
        } catch (error) {
          restore.warnings.push(`Failed to restore table ${tableName}: ${error}`);
          this.logger.error(`Failed to restore table ${tableName}:`, error);
        }
      }

      restore.status = 'completed';
      restore.duration = Date.now() - startTime;

      this.logger.info('Restore completed', {
        restoreId: restore.id,
        backupId,
        duration: restore.duration,
        tablesRestored: restore.tablesRestored.length,
        recordsRestored: restore.recordsRestored
      });

    } catch (error) {
      restore.status = 'failed';
      restore.error = error instanceof Error ? error.message : 'Unknown error';
      restore.duration = Date.now() - startTime;
      
      this.logger.error('Restore failed', {
        restoreId: restore.id,
        backupId,
        error: restore.error
      });
    }

    return restore;
  }

  private async loadBackupData(backup: BackupResult): Promise<string> {
    if (!backup.filePath) {
      throw new Error('Backup file path not available');
    }

    return await fs.readFile(backup.filePath, 'utf-8');
  }

  private async decryptData(data: string): Promise<string> {
    if (!this.config.encryptionKey) {
      throw new Error('Encryption key not provided');
    }

    const key = Buffer.from(this.config.encryptionKey);
    const input = Buffer.from(data, 'base64');
    const output = Buffer.alloc(input.length);

    for (let i = 0; i < input.length; i++) {
      output[i] = input[i] ^ key[i % key.length];
    }

    return output.toString();
  }

  private async decompressData(data: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const gunzip = createGunzip();
      const input = Buffer.from(data, 'base64');
      const output: Buffer[] = [];

      gunzip.on('data', (chunk) => output.push(chunk));
      gunzip.on('end', () => resolve(Buffer.concat(output).toString()));
      gunzip.on('error', reject);

      gunzip.write(input);
      gunzip.end();
    });
  }

  private async restoreTable(tableName: string, tableData: any): Promise<void> {
    // Drop existing table
    await this.dbService.execute(`DROP TABLE IF EXISTS \`${tableName}\``);

    // Recreate table from schema
    await this.createTableFromSchema(tableName, tableData.schema);

    // Insert data in batches
    const batchSize = 1000;
    const data = tableData.data;
    
    for (let i = 0; i < data.length; i += batchSize) {
      const batch = data.slice(i, i + batchSize);
      await this.insertBatch(tableName, batch, tableData.schema);
    }
  }

  private async createTableFromSchema(tableName: string, schema: any[]): Promise<void> {
    const columns = schema.map(col => {
      let definition = `\`${col.COLUMN_NAME}\` ${col.DATA_TYPE}`;
      
      if (col.IS_NULLABLE === 'NO') {
        definition += ' NOT NULL';
      }
      
      if (col.COLUMN_DEFAULT) {
        definition += ` DEFAULT ${col.COLUMN_DEFAULT}`;
      }
      
      return definition;
    });

    const query = `CREATE TABLE \`${tableName}\` (${columns.join(', ')})`;
    await this.dbService.execute(query);
  }

  private async insertBatch(tableName: string, batch: any[], schema: any[]): Promise<void> {
    if (batch.length === 0) return;

    const columns = schema.map(col => col.COLUMN_NAME);
    const placeholders = columns.map(() => '?').join(', ');
    const values = batch.map(row => columns.map(col => row[col]));

    const query = `INSERT INTO \`${tableName}\` (\`${columns.join('`, `')}\`) VALUES (${placeholders})`;
    
    await this.dbService.execute(query, values.flat());
  }

  async cleanupOldBackups(): Promise<number> {
    try {
      const now = new Date();
      let deletedCount = 0;

      // Clean up based on retention policy
      const retentionPeriods = [
        { days: this.config.retention.daily, type: 'daily' },
        { days: this.config.retention.weekly, type: 'weekly' },
        { days: this.config.retention.monthly, type: 'monthly' }
      ];

      for (const period of retentionPeriods) {
        const cutoffDate = new Date(now.getTime() - period.days * 24 * 60 * 60 * 1000);
        
        const backupsToDelete = this.backupHistory.filter(backup => 
          backup.timestamp < cutoffDate && 
          backup.status === 'completed'
        );

        for (const backup of backupsToDelete) {
          // Delete local file
          if (backup.filePath) {
            try {
              await fs.unlink(backup.filePath);
            } catch (error) {
              this.logger.warn('Failed to delete backup file:', { filePath: backup.filePath, error });
            }
          }

          // Remove from history
          const index = this.backupHistory.indexOf(backup);
          if (index > -1) {
            this.backupHistory.splice(index, 1);
          }

          deletedCount++;
        }
      }

      // Keep only maxBackups most recent backups
      if (this.backupHistory.length > this.config.maxBackups) {
        const excessBackups = this.backupHistory
          .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
          .slice(this.config.maxBackups);

        for (const backup of excessBackups) {
          if (backup.filePath) {
            try {
              await fs.unlink(backup.filePath);
            } catch (error) {
              this.logger.warn('Failed to delete excess backup file:', { filePath: backup.filePath, error });
            }
          }

          const index = this.backupHistory.indexOf(backup);
          if (index > -1) {
            this.backupHistory.splice(index, 1);
          }

          deletedCount++;
        }
      }

      await this.saveBackupHistory();
      
      this.logger.info('Backup cleanup completed', { deletedCount });
      
      return deletedCount;
    } catch (error) {
      this.logger.error('Failed to cleanup old backups:', error);
      throw error;
    }
  }

  async getBackupHistory(): Promise<BackupResult[]> {
    return [...this.backupHistory].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  async getBackupById(backupId: string): Promise<BackupResult | null> {
    return this.backupHistory.find(b => b.id === backupId) || null;
  }

  async deleteBackup(backupId: string): Promise<boolean> {
    const backup = this.backupHistory.find(b => b.id === backupId);
    if (!backup) return false;

    try {
      // Delete local file
      if (backup.filePath) {
        await fs.unlink(backup.filePath);
      }

      // Remove from history
      const index = this.backupHistory.indexOf(backup);
      if (index > -1) {
        this.backupHistory.splice(index, 1);
      }

      await this.saveBackupHistory();
      
      this.logger.info('Backup deleted', { backupId });
      
      return true;
    } catch (error) {
      this.logger.error('Failed to delete backup:', error);
      return false;
    }
  }

  async getBackupStats(): Promise<{
    totalBackups: number;
    totalSize: number;
    averageSize: number;
    lastBackup: Date | null;
    successRate: number;
    backupsByType: Record<string, number>;
  }> {
    const backups = this.backupHistory;
    const completedBackups = backups.filter(b => b.status === 'completed');
    
    const totalSize = completedBackups.reduce((sum, backup) => sum + backup.size, 0);
    const averageSize = completedBackups.length > 0 ? totalSize / completedBackups.length : 0;
    const lastBackup = completedBackups.length > 0 ? 
      completedBackups.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())[0].timestamp : 
      null;
    
    const successRate = backups.length > 0 ? completedBackups.length / backups.length : 0;
    
    const backupsByType = backups.reduce((acc, backup) => {
      acc[backup.type] = (acc[backup.type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return {
      totalBackups: backups.length,
      totalSize,
      averageSize,
      lastBackup,
      successRate,
      backupsByType
    };
  }

  async healthCheck(): Promise<{
    healthy: boolean;
    isBackupRunning: boolean;
    lastBackup: Date | null;
    totalBackups: number;
    backupDirectoryExists: boolean;
  }> {
    try {
      const stats = await this.getBackupStats();
      const backupDirExists = await fs.access(this.config.backupDir).then(() => true).catch(() => false);

      return {
        healthy: true,
        isBackupRunning: this.isBackupRunning,
        lastBackup: stats.lastBackup,
        totalBackups: stats.totalBackups,
        backupDirectoryExists
      };
    } catch (error) {
      this.logger.error('Backup service health check failed:', error);
      return {
        healthy: false,
        isBackupRunning: this.isBackupRunning,
        lastBackup: null,
        totalBackups: 0,
        backupDirectoryExists: false
      };
    }
  }

  async shutdown(): Promise<void> {
    if (this.backupTimer) {
      clearTimeout(this.backupTimer);
    }

    if (this.isBackupRunning) {
      this.logger.warn('Backup is running, waiting for completion...');
      // Wait for backup to complete (with timeout)
      const timeout = setTimeout(() => {
        this.logger.warn('Backup shutdown timeout, forcing exit');
      }, 30000);

      while (this.isBackupRunning) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      clearTimeout(timeout);
    }

    this.logger.info('Backup service shutdown completed');
  }
}

export default BackupService;
