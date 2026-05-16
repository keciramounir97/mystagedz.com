import { Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { createLogger } from 'winston';
import sharp from 'sharp';
import { DatabaseService } from './database.service';

interface FileUploadOptions {
  maxSize?: number;
  allowedTypes?: string[];
  destination?: string;
  generateThumbnails?: boolean;
  thumbnailSize?: { width: number; height: number };
}

interface UploadedFile {
  id: string;
  originalName: string;
  fileName: string;
  mimeType: string;
  size: number;
  path: string;
  thumbnailPath?: string;
  uploadedBy: number;
  createdAt: Date;
}

export class FileService {
  private dbService: DatabaseService;
  private logger: createLogger.Logger;
  private uploadDir: string;
  private thumbnailDir: string;

  constructor(dbService: DatabaseService, uploadDir: string = 'uploads') {
    this.dbService = dbService;
    this.logger = createLogger({
      level: 'info',
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString()
      }
    });
    this.uploadDir = uploadDir;
    this.thumbnailDir = path.join(uploadDir, 'thumbnails');
    this.ensureDirectories();
  }

  private async ensureDirectories(): Promise<void> {
    try {
      await fs.mkdir(this.uploadDir, { recursive: true });
      await fs.mkdir(this.thumbnailDir, { recursive: true });
    } catch (error) {
      this.logger.error('Failed to create upload directories:', error);
    }
  }

  private generateFileName(originalName: string): string {
    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 15);
    const extension = path.extname(originalName);
    const baseName = path.basename(originalName, extension);
    return `${baseName}_${timestamp}_${randomString}${extension}`;
  }

  private generateFileId(): string {
    return Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
  }

  private validateFileType(file: Express.Multer.File, allowedTypes: string[]): boolean {
    if (allowedTypes.length === 0) return true;
    
    return allowedTypes.some(type => {
      if (type.startsWith('.')) {
        return file.originalname.toLowerCase().endsWith(type.toLowerCase());
      }
      return file.mimetype.match(type.replace('*', '.*'));
    });
  }

  private async createThumbnail(filePath: string, thumbnailPath: string, size: { width: number; height: number }): Promise<void> {
    try {
      await sharp(filePath)
        .resize(size.width, size.height, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .jpeg({ quality: 80 })
        .toFile(thumbnailPath);
    } catch (error) {
      this.logger.error('Failed to create thumbnail:', error);
      // Don't throw error, just log it - thumbnail creation is optional
    }
  }

  private async saveFileToDatabase(fileData: UploadedFile): Promise<void> {
    try {
      await this.dbService.execute(
        'INSERT INTO files (id, originalName, fileName, mimeType, size, path, thumbnailPath, uploadedBy, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          fileData.id,
          fileData.originalName,
          fileData.fileName,
          fileData.mimeType,
          fileData.size,
          fileData.path,
          fileData.thumbnailPath,
          fileData.uploadedBy,
          fileData.createdAt
        ]
      );
    } catch (error) {
      this.logger.error('Failed to save file to database:', error);
      throw error;
    }
  }

  private async deleteFileFromDatabase(fileId: string): Promise<void> {
    try {
      await this.dbService.execute('DELETE FROM files WHERE id = ?', [fileId]);
    } catch (error) {
      this.logger.error('Failed to delete file from database:', error);
      throw error;
    }
  }

  private async deleteFileFromDisk(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      this.logger.error('Failed to delete file from disk:', error);
      // Don't throw error, file might not exist
    }
  }

  createMulterUpload(options: FileUploadOptions = {}): multer.Multer {
    const {
      maxSize = 10 * 1024 * 1024, // 10MB default
      allowedTypes = [],
      destination = this.uploadDir,
      generateThumbnails = false,
      thumbnailSize = { width: 200, height: 200 }
    } = options;

    const storage = multer.diskStorage({
      destination: (req, file, cb) => {
        cb(null, destination);
      },
      filename: (req, file, cb) => {
        const fileName = this.generateFileName(file.originalname);
        cb(null, fileName);
      }
    });

    const fileFilter = (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
      if (!this.validateFileType(file, allowedTypes)) {
        cb(new Error(`File type not allowed. Allowed types: ${allowedTypes.join(', ')}`));
        return;
      }
      cb(null, true);
    };

    return multer({
      storage,
      limits: {
        fileSize: maxSize,
        files: 10 // Max 10 files per request
      },
      fileFilter
    });
  }

  async processUploadedFiles(
    files: Express.Multer.File[],
    uploadedBy: number,
    options: FileUploadOptions = {}
  ): Promise<UploadedFile[]> {
    const {
      generateThumbnails = false,
      thumbnailSize = { width: 200, height: 200 }
    } = options;

    const uploadedFiles: UploadedFile[] = [];

    for (const file of files) {
      try {
        const fileId = this.generateFileId();
        let thumbnailPath: string | undefined;

        // Create thumbnail if enabled and file is an image
        if (generateThumbnails && file.mimetype.startsWith('image/')) {
          thumbnailPath = path.join(this.thumbnailDir, `thumb_${file.filename}`);
          await this.createThumbnail(file.path, thumbnailPath, thumbnailSize);
        }

        const fileData: UploadedFile = {
          id: fileId,
          originalName: file.originalname,
          fileName: file.filename,
          mimeType: file.mimetype,
          size: file.size,
          path: file.path,
          thumbnailPath,
          uploadedBy,
          createdAt: new Date()
        };

        // Save to database
        await this.saveFileToDatabase(fileData);
        uploadedFiles.push(fileData);

        this.logger.info('File uploaded successfully', {
          fileId,
          fileName: file.filename,
          size: file.size,
          uploadedBy
        });
      } catch (error) {
        this.logger.error('Failed to process uploaded file:', error);
        // Clean up file if processing failed
        await this.deleteFileFromDisk(file.path);
      }
    }

    return uploadedFiles;
  }

  async getFileById(fileId: string): Promise<UploadedFile | null> {
    try {
      const file = await this.dbService.queryOne<UploadedFile>(
        'SELECT * FROM files WHERE id = ?',
        [fileId]
      );

      if (!file) {
        return null;
      }

      // Check if file exists on disk
      try {
        await fs.access(file.path);
      } catch {
        this.logger.warn('File not found on disk, removing from database', { fileId });
        await this.deleteFileFromDatabase(fileId);
        return null;
      }

      return file;
    } catch (error) {
      this.logger.error('Failed to get file by ID:', error);
      throw error;
    }
  }

  async getFilesByUser(
    uploadedBy: number,
    page: number = 1,
    limit: number = 20
  ): Promise<{
    files: UploadedFile[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    try {
      const offset = (page - 1) * limit;

      const [files, totalResult] = await Promise.all([
        this.dbService.query<UploadedFile>(
          'SELECT * FROM files WHERE uploadedBy = ? ORDER BY createdAt DESC LIMIT ? OFFSET ?',
          [uploadedBy, limit, offset]
        ),
        this.dbService.queryOne<{ total: number }>(
          'SELECT COUNT(*) as total FROM files WHERE uploadedBy = ?',
          [uploadedBy]
        )
      ]);

      const total = totalResult?.total || 0;
      const totalPages = Math.ceil(total / limit);

      return {
        files: files || [],
        total,
        page,
        totalPages
      };
    } catch (error) {
      this.logger.error('Failed to get files by user:', error);
      throw error;
    }
  }

  async deleteFile(fileId: string, deletedBy: number): Promise<void> {
    try {
      const file = await this.getFileById(fileId);
      
      if (!file) {
        throw new Error('File not found');
      }

      // Check if user has permission to delete the file
      if (file.uploadedBy !== deletedBy) {
        throw new Error('You do not have permission to delete this file');
      }

      // Delete from disk
      await this.deleteFileFromDisk(file.path);
      
      // Delete thumbnail if exists
      if (file.thumbnailPath) {
        await this.deleteFileFromDisk(file.thumbnailPath);
      }

      // Delete from database
      await this.deleteFileFromDatabase(fileId);

      this.logger.info('File deleted successfully', { fileId, deletedBy });
    } catch (error) {
      this.logger.error('Failed to delete file:', error);
      throw error;
    }
  }

  async updateFile(fileId: string, updates: Partial<Pick<UploadedFile, 'originalName'>>): Promise<UploadedFile> {
    try {
      const file = await this.getFileById(fileId);
      
      if (!file) {
        throw new Error('File not found');
      }

      const updateFields = [];
      const updateValues = [];

      if (updates.originalName !== undefined) {
        updateFields.push('originalName = ?');
        updateValues.push(updates.originalName);
      }

      if (updateFields.length === 0) {
        throw new Error('No valid fields to update');
      }

      updateFields.push('updatedAt = ?');
      updateValues.push(new Date());
      updateValues.push(fileId);

      await this.dbService.execute(
        `UPDATE files SET ${updateFields.join(', ')} WHERE id = ?`,
        updateValues
      );

      // Get updated file
      const updatedFile = await this.getFileById(fileId);
      
      if (!updatedFile) {
        throw new Error('Failed to retrieve updated file');
      }

      this.logger.info('File updated successfully', { fileId });
      return updatedFile;
    } catch (error) {
      this.logger.error('Failed to update file:', error);
      throw error;
    }
  }

  async getFileStats(uploadedBy?: number): Promise<{
    totalFiles: number;
    totalSize: number;
    filesByType: Record<string, number>;
    recentUploads: number;
  }> {
    try {
      let whereClause = '';
      let whereParams: any[] = [];

      if (uploadedBy) {
        whereClause = 'WHERE uploadedBy = ?';
        whereParams = [uploadedBy];
      }

      const [totalResult, sizeResult, typeResult, recentResult] = await Promise.all([
        this.dbService.queryOne<{ total: number }>(
          `SELECT COUNT(*) as total FROM files ${whereClause}`,
          whereParams
        ),
        this.dbService.queryOne<{ totalSize: number }>(
          `SELECT SUM(size) as totalSize FROM files ${whereClause}`,
          whereParams
        ),
        this.dbService.query<{ mimeType: string; count: number }>(
          `SELECT mimeType, COUNT(*) as count FROM files ${whereClause} GROUP BY mimeType`,
          whereParams
        ),
        this.dbService.queryOne<{ recent: number }>(
          `SELECT COUNT(*) as recent FROM files ${whereClause} AND createdAt >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
          whereParams
        )
      ]);

      const filesByType = typeResult.reduce((acc, row) => {
        const type = row.mimeType.split('/')[0] || 'other';
        acc[type] = (acc[type] || 0) + row.count;
        return acc;
      }, {} as Record<string, number>);

      return {
        totalFiles: totalResult?.total || 0,
        totalSize: sizeResult?.totalSize || 0,
        filesByType,
        recentUploads: recentResult?.recent || 0
      };
    } catch (error) {
      this.logger.error('Failed to get file stats:', error);
      throw error;
    }
  }

  async cleanupOldFiles(daysOld: number = 30): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      // Get files to delete
      const filesToDelete = await this.dbService.query<UploadedFile>(
        'SELECT * FROM files WHERE createdAt < ?',
        [cutoffDate]
      );

      let deletedCount = 0;

      for (const file of filesToDelete) {
        try {
          // Delete from disk
          await this.deleteFileFromDisk(file.path);
          
          // Delete thumbnail if exists
          if (file.thumbnailPath) {
            await this.deleteFileFromDisk(file.thumbnailPath);
          }

          // Delete from database
          await this.deleteFileFromDatabase(file.id);
          
          deletedCount++;
        } catch (error) {
          this.logger.error('Failed to delete old file:', { fileId: file.id, error });
        }
      }

      this.logger.info('Cleanup completed', { deletedCount, daysOld });
      return deletedCount;
    } catch (error) {
      this.logger.error('Failed to cleanup old files:', error);
      throw error;
    }
  }
}

export default FileService;
