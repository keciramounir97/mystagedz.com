import { Request, Response } from 'express';
import { createLogger } from 'winston';
import { DatabaseService } from './database.service';
import { AuthService } from './auth.service';

interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: Date;
  requestId?: string;
}

interface PaginationOptions {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export class ApiService {
  private dbService: DatabaseService;
  private authService: AuthService;
  private logger: createLogger.Logger;

  constructor(dbService: DatabaseService, authService: AuthService) {
    this.dbService = dbService;
    this.authService = authService;
    this.logger = createLogger({
      level: 'info',
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString()
      }
    });
  }

  private createResponse<T>(
    success: boolean,
    data?: T,
    error?: string,
    message?: string,
    requestId?: string
  ): ApiResponse<T> {
    return {
      success,
      data,
      error,
      message,
      timestamp: new Date(),
      requestId
    };
  }

  private async paginate<T>(
    query: string,
    params: any[],
    options: PaginationOptions,
    countQuery?: string,
    countParams?: any[]
  ): Promise<PaginatedResponse<T>> {
    const { page, limit, sortBy, sortOrder } = options;
    const offset = (page - 1) * limit;

    // Build the main query with pagination
    let paginatedQuery = query;
    if (sortBy) {
      paginatedQuery += ` ORDER BY ${sortBy} ${sortOrder || 'asc'}`;
    }
    paginatedQuery += ` LIMIT ? OFFSET ?`;

    const paginatedParams = [...params, limit, offset];

    // Execute both queries
    const [items, totalResult] = await Promise.all([
      this.dbService.query<T>(paginatedQuery, paginatedParams),
      countQuery ? 
        this.dbService.queryOne<{ total: number }>(countQuery, countParams || params) :
        Promise.resolve({ total: 0 })
    ]);

    const total = totalResult?.total || items.length;
    const totalPages = Math.ceil(total / limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1
    };
  }

  // User management endpoints
  async getUsers(req: Request, res: Response): Promise<void> {
    try {
      const { page = 1, limit = 10, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
      
      const options = {
        page: Number(page),
        limit: Number(limit),
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc'
      };

      const result = await this.paginate(
        'SELECT id, email, name, role, isActive, createdAt, updatedAt FROM users',
        [],
        options,
        'SELECT COUNT(*) as total FROM users'
      );

      res.json(this.createResponse(true, result, undefined, 'Users retrieved successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to get users:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to retrieve users', undefined, req.id));
    }
  }

  async getUserById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      
      const user = await this.dbService.queryOne(
        'SELECT id, email, name, role, isActive, createdAt, updatedAt FROM users WHERE id = ?',
        [id]
      );

      if (!user) {
        return res.status(404).json(this.createResponse(false, undefined, 'User not found', undefined, req.id));
      }

      res.json(this.createResponse(true, user, undefined, 'User retrieved successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to get user by ID:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to retrieve user', undefined, req.id));
    }
  }

  async createUser(req: Request, res: Response): Promise<void> {
    try {
      const { email, password, name, role = 'student' } = req.body;

      // Validate required fields
      if (!email || !password || !name) {
        return res.status(400).json(this.createResponse(false, undefined, 'Missing required fields', undefined, req.id));
      }

      // Check if user already exists
      const existingUser = await this.dbService.queryOne(
        'SELECT id FROM users WHERE email = ?',
        [email]
      );

      if (existingUser) {
        return res.status(409).json(this.createResponse(false, undefined, 'User with this email already exists', undefined, req.id));
      }

      // Create user using auth service
      const result = await this.authService.register({
        email,
        password,
        name,
        role
      });

      res.status(201).json(this.createResponse(true, result, undefined, 'User created successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to create user:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to create user', undefined, req.id));
    }
  }

  async updateUser(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, email } = req.body;

      // Check if user exists
      const existingUser = await this.dbService.queryOne(
        'SELECT id FROM users WHERE id = ?',
        [id]
      );

      if (!existingUser) {
        return res.status(404).json(this.createResponse(false, undefined, 'User not found', undefined, req.id));
      }

      // Update user
      const updatedUser = await this.authService.updateProfile(Number(id), { name, email });

      res.json(this.createResponse(true, updatedUser, undefined, 'User updated successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to update user:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to update user', undefined, req.id));
    }
  }

  async deleteUser(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      // Check if user exists
      const existingUser = await this.dbService.queryOne(
        'SELECT id FROM users WHERE id = ?',
        [id]
      );

      if (!existingUser) {
        return res.status(404).json(this.createResponse(false, undefined, 'User not found', undefined, req.id));
      }

      // Deactivate user (soft delete)
      await this.authService.deactivateUser(Number(id));

      res.json(this.createResponse(true, undefined, undefined, 'User deactivated successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to delete user:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to delete user', undefined, req.id));
    }
  }

  // Document management endpoints
  async getDocuments(req: Request, res: Response): Promise<void> {
    try {
      const { page = 1, limit = 10, sortBy = 'createdAt', sortOrder = 'desc', status } = req.query;
      
      const options = {
        page: Number(page),
        limit: Number(limit),
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc'
      };

      let whereClause = '';
      let whereParams: any[] = [];

      if (status) {
        whereClause = 'WHERE status = ?';
        whereParams = [status];
      }

      const result = await this.paginate(
        `SELECT id, title, description, status, createdBy, createdAt, updatedAt FROM documents ${whereClause}`,
        whereParams,
        options,
        `SELECT COUNT(*) as total FROM documents ${whereClause}`,
        whereParams
      );

      res.json(this.createResponse(true, result, undefined, 'Documents retrieved successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to get documents:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to retrieve documents', undefined, req.id));
    }
  }

  async getDocumentById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      
      const document = await this.dbService.queryOne(
        'SELECT id, title, description, content, status, createdBy, createdAt, updatedAt FROM documents WHERE id = ?',
        [id]
      );

      if (!document) {
        return res.status(404).json(this.createResponse(false, undefined, 'Document not found', undefined, req.id));
      }

      res.json(this.createResponse(true, document, undefined, 'Document retrieved successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to get document by ID:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to retrieve document', undefined, req.id));
    }
  }

  async createDocument(req: Request, res: Response): Promise<void> {
    try {
      const { title, description, content, status = 'draft' } = req.body;
      const userId = (req as any).user?.id;

      // Validate required fields
      if (!title) {
        return res.status(400).json(this.createResponse(false, undefined, 'Title is required', undefined, req.id));
      }

      // Create document
      const result = await this.dbService.execute(
        'INSERT INTO documents (title, description, content, status, createdBy, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [title, description, content, status, userId, new Date(), new Date()]
      );

      // Get created document
      const document = await this.dbService.queryOne(
        'SELECT id, title, description, content, status, createdBy, createdAt, updatedAt FROM documents WHERE id = ?',
        [result.insertId]
      );

      res.status(201).json(this.createResponse(true, document, undefined, 'Document created successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to create document:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to create document', undefined, req.id));
    }
  }

  async updateDocument(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { title, description, content, status } = req.body;

      // Check if document exists
      const existingDocument = await this.dbService.queryOne(
        'SELECT id FROM documents WHERE id = ?',
        [id]
      );

      if (!existingDocument) {
        return res.status(404).json(this.createResponse(false, undefined, 'Document not found', undefined, req.id));
      }

      // Update document
      const updateFields = [];
      const updateValues = [];

      if (title !== undefined) {
        updateFields.push('title = ?');
        updateValues.push(title);
      }
      if (description !== undefined) {
        updateFields.push('description = ?');
        updateValues.push(description);
      }
      if (content !== undefined) {
        updateFields.push('content = ?');
        updateValues.push(content);
      }
      if (status !== undefined) {
        updateFields.push('status = ?');
        updateValues.push(status);
      }

      if (updateFields.length === 0) {
        return res.status(400).json(this.createResponse(false, undefined, 'No fields to update', undefined, req.id));
      }

      updateFields.push('updatedAt = ?');
      updateValues.push(new Date());
      updateValues.push(id);

      await this.dbService.execute(
        `UPDATE documents SET ${updateFields.join(', ')} WHERE id = ?`,
        updateValues
      );

      // Get updated document
      const document = await this.dbService.queryOne(
        'SELECT id, title, description, content, status, createdBy, createdAt, updatedAt FROM documents WHERE id = ?',
        [id]
      );

      res.json(this.createResponse(true, document, undefined, 'Document updated successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to update document:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to update document', undefined, req.id));
    }
  }

  async deleteDocument(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      // Check if document exists
      const existingDocument = await this.dbService.queryOne(
        'SELECT id FROM documents WHERE id = ?',
        [id]
      );

      if (!existingDocument) {
        return res.status(404).json(this.createResponse(false, undefined, 'Document not found', undefined, req.id));
      }

      // Delete document
      await this.dbService.execute(
        'DELETE FROM documents WHERE id = ?',
        [id]
      );

      res.json(this.createResponse(true, undefined, undefined, 'Document deleted successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to delete document:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to delete document', undefined, req.id));
    }
  }

  // Statistics and analytics endpoints
  async getStats(req: Request, res: Response): Promise<void> {
    try {
      const [userStats, documentStats, loginStats] = await Promise.all([
        // User statistics
        this.dbService.queryOne(`
          SELECT 
            COUNT(*) as totalUsers,
            COUNT(CASE WHEN isActive = 1 THEN 1 END) as activeUsers,
            COUNT(CASE WHEN createdAt >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 END) as newUsersThisWeek,
            COUNT(CASE WHEN lastLogin >= DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN 1 END) as recentLogins
          FROM users
        `),
        // Document statistics
        this.dbService.queryOne(`
          SELECT 
            COUNT(*) as totalDocuments,
            COUNT(CASE WHEN status = 'published' THEN 1 END) as publishedDocuments,
            COUNT(CASE WHEN status = 'draft' THEN 1 END) as draftDocuments,
            COUNT(CASE WHEN createdAt >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 END) as documentsThisWeek
          FROM documents
        `),
        // Login statistics
        this.authService.getLoginStats()
      ]);

      const stats = {
        users: userStats,
        documents: documentStats,
        logins: loginStats,
        timestamp: new Date()
      };

      res.json(this.createResponse(true, stats, undefined, 'Statistics retrieved successfully', req.id));
    } catch (error) {
      this.logger.error('Failed to get stats:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Failed to retrieve statistics', undefined, req.id));
    }
  }

  // Health check endpoint
  async healthCheck(req: Request, res: Response): Promise<void> {
    try {
      const health = await this.dbService.getHealthStatus();
      
      const status = health.database && health.redis ? 'healthy' : 'unhealthy';
      const statusCode = status === 'healthy' ? 200 : 503;

      res.status(statusCode).json(this.createResponse(true, {
        status,
        database: health.database,
        redis: health.redis,
        poolConnections: health.poolConnections,
        timestamp: new Date(),
        uptime: process.uptime()
      }, undefined, `Service is ${status}`, req.id));
    } catch (error) {
      this.logger.error('Health check failed:', error);
      res.status(503).json(this.createResponse(false, undefined, 'Health check failed', undefined, req.id));
    }
  }

  // Search endpoint
  async search(req: Request, res: Response): Promise<void> {
    try {
      const { query, type = 'all', page = 1, limit = 10 } = req.query;

      if (!query) {
        return res.status(400).json(this.createResponse(false, undefined, 'Search query is required', undefined, req.id));
      }

      const searchQuery = `%${query}%`;
      const options = {
        page: Number(page),
        limit: Number(limit),
        sortBy: 'createdAt',
        sortOrder: 'desc' as const
      };

      let results: any = {};

      if (type === 'all' || type === 'users') {
        results.users = await this.paginate(
          'SELECT id, email, name, role, isActive, createdAt, updatedAt FROM users WHERE name LIKE ? OR email LIKE ?',
          [searchQuery, searchQuery],
          options,
          'SELECT COUNT(*) as total FROM users WHERE name LIKE ? OR email LIKE ?',
          [searchQuery, searchQuery]
        );
      }

      if (type === 'all' || type === 'documents') {
        results.documents = await this.paginate(
          'SELECT id, title, description, status, createdBy, createdAt, updatedAt FROM documents WHERE title LIKE ? OR description LIKE ?',
          [searchQuery, searchQuery],
          options,
          'SELECT COUNT(*) as total FROM documents WHERE title LIKE ? OR description LIKE ?',
          [searchQuery, searchQuery]
        );
      }

      res.json(this.createResponse(true, results, undefined, 'Search completed successfully', req.id));
    } catch (error) {
      this.logger.error('Search failed:', error);
      res.status(500).json(this.createResponse(false, undefined, 'Search failed', undefined, req.id));
    }
  }
}

export default ApiService;
