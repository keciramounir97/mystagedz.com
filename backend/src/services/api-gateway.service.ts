import { createLogger } from 'winston';
import { RateLimitService } from './rate-limit.service';
import { CacheService } from './cache.service';
import { EventEmitter } from 'events';

export interface GatewayRoute {
  id: string;
  path: string;
  method: string | string[];
  target: string;
  timeout: number;
  retries: number;
  circuitBreaker: {
    enabled: boolean;
    threshold: number;
    timeout: number;
  };
  rateLimit: {
    enabled: boolean;
    requests: number;
    window: number;
  };
  authentication: {
    required: boolean;
    roles: string[];
  };
  transformation: {
    request?: (req: any) => any;
    response?: (res: any) => any;
  };
  metadata: Record<string, any>;
}

export interface GatewayRequest {
  id: string;
  timestamp: Date;
  method: string;
  path: string;
  headers: Record<string, string>;
  query: Record<string, any>;
  body: any;
  user?: {
    id: number;
    roles: string[];
  };
  route?: GatewayRoute;
}

export interface GatewayResponse {
  id: string;
  requestId: string;
  status: number;
  headers: Record<string, string>;
  body: any;
  duration: number;
  fromCache: boolean;
  route?: GatewayRoute;
  error?: string;
}

export interface CircuitBreakerState {
  state: 'closed' | 'open' | 'half-open';
  failures: number;
  lastFailureTime: Date;
  nextAttemptTime: Date;
  successCount: number;
}

export interface GatewayStats {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageResponseTime: number;
  requestsPerSecond: number;
  cacheHitRate: number;
  circuitBreakerTrips: number;
  rateLimitHits: number;
  topRoutes: Array<{
    path: string;
    requests: number;
    averageTime: number;
  }>;
  errorsByType: Record<string, number>;
}

export interface GatewayConfig {
  timeout: number;
  retries: number;
  enableCaching: boolean;
  cacheTTL: number;
  enableCircuitBreaker: boolean;
  circuitBreakerThreshold: number;
  circuitBreakerTimeout: number;
  enableRateLimiting: boolean;
  defaultRateLimit: number;
  enableMetrics: boolean;
  enableLogging: boolean;
  routes: GatewayRoute[];
}

export class APIGatewayService extends EventEmitter {
  private logger: createLogger.Logger;
  private config: GatewayConfig;
  private rateLimitService: RateLimitService;
  private cacheService: CacheService;
  
  private routes: Map<string, GatewayRoute> = new Map();
  private circuitBreakers: Map<string, CircuitBreakerState> = new Map();
  private stats: GatewayStats;
  private requestCache: Map<string, GatewayResponse> = new Map();
  
  private isRunning = false;

  constructor(
    rateLimitService: RateLimitService,
    cacheService: CacheService,
    config: GatewayConfig
  ) {
    super();
    
    this.rateLimitService = rateLimitService;
    this.cacheService = cacheService;
    this.config = config;
    this.logger = createLogger({
      level: 'info',
      format: (info) => `${info.timestamp} [${info.level}] ${info.message}`,
      defaultMeta: {
        timestamp: new Date().toISOString()
      }
    });

    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      averageResponseTime: 0,
      requestsPerSecond: 0,
      cacheHitRate: 0,
      circuitBreakerTrips: 0,
      rateLimitHits: 0,
      topRoutes: [],
      errorsByType: {}
    };

    this.initializeRoutes();
  }

  private initializeRoutes(): void {
    this.config.routes.forEach(route => {
      const key = `${route.method}:${route.path}`;
      this.routes.set(key, route);
      
      if (route.circuitBreaker.enabled) {
        this.circuitBreakers.set(key, {
          state: 'closed',
          failures: 0,
          lastFailureTime: new Date(),
          nextAttemptTime: new Date(),
          successCount: 0
        });
      }
    });

    this.logger.info('API Gateway routes initialized', { count: this.routes.size });
  }

  async start(): Promise<void> {
    if (this.isRunning) return;

    this.isRunning = true;
    this.logger.info('API Gateway service started');
    this.emit('started');
  }

  async stop(): Promise<void> {
    if (!this.isRunning) return;

    this.isRunning = false;
    this.logger.info('API Gateway service stopped');
    this.emit('stopped');
  }

  async handleRequest(request: GatewayRequest): Promise<GatewayResponse> {
    const startTime = Date.now();
    const response: GatewayResponse = {
      id: `resp_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`,
      requestId: request.id,
      status: 500,
      headers: {},
      body: null,
      duration: 0,
      fromCache: false
    };

    try {
      // Find matching route
      const route = this.findRoute(request);
      if (!route) {
        response.status = 404;
        response.body = { error: 'Route not found' };
        return response;
      }

      response.route = route;

      // Check authentication
      if (route.authentication.required) {
        const authResult = await this.checkAuthentication(request, route);
        if (!authResult.success) {
          response.status = 401;
          response.body = { error: authResult.error };
          return response;
        }
      }

      // Check rate limiting
      if (route.rateLimit.enabled) {
        const rateLimitResult = await this.checkRateLimit(request, route);
        if (!rateLimitResult.success) {
          response.status = 429;
          response.body = { error: 'Rate limit exceeded' };
          this.stats.rateLimitHits++;
          return response;
        }
      }

      // Check circuit breaker
      if (route.circuitBreaker.enabled) {
        const circuitBreakerState = this.circuitBreakers.get(`${route.method}:${route.path}`);
        if (circuitBreakerState?.state === 'open') {
          response.status = 503;
          response.body = { error: 'Service unavailable' };
          return response;
        }
      }

      // Check cache
      if (this.config.enableCaching) {
        const cachedResponse = await this.checkCache(request, route);
        if (cachedResponse) {
          response.status = cachedResponse.status;
          response.headers = cachedResponse.headers;
          response.body = cachedResponse.body;
          response.fromCache = true;
          response.duration = Date.now() - startTime;
          return response;
        }
      }

      // Process request
      const result = await this.processRequest(request, route);
      
      response.status = result.status;
      response.headers = result.headers;
      response.body = result.body;
      response.duration = Date.now() - startTime;

      // Update circuit breaker
      if (route.circuitBreaker.enabled) {
        this.updateCircuitBreaker(route, result.status >= 400);
      }

      // Cache response
      if (this.config.enableCaching && result.status === 200) {
        await this.cacheResponse(request, route, response);
      }

      // Update stats
      this.updateStats(request, response);

    } catch (error) {
      response.status = 500;
      response.body = { error: 'Internal server error' };
      response.duration = Date.now() - startTime;
      
      this.logger.error('Gateway request failed:', error);
      this.stats.failedRequests++;
    }

    return response;
  }

  private findRoute(request: GatewayRequest): GatewayRoute | undefined {
    for (const [key, route] of this.routes) {
      const [method, path] = key.split(':');
      
      // Check method
      if (Array.isArray(route.method)) {
        if (!route.method.includes(request.method)) continue;
      } else if (route.method !== request.method) {
        continue;
      }

      // Check path (simple matching - can be enhanced with regex)
      if (this.pathMatches(request.path, route.path)) {
        return route;
      }
    }

    return undefined;
  }

  private pathMatches(requestPath: string, routePath: string): boolean {
    // Simple path matching - can be enhanced with regex parameters
    if (routePath === requestPath) return true;
    
    // Handle wildcard paths
    if (routePath.includes('*')) {
      const regex = new RegExp(routePath.replace('*', '.*'));
      return regex.test(requestPath);
    }
    
    return false;
  }

  private async checkAuthentication(request: GatewayRequest, route: GatewayRoute): Promise<{ success: boolean; error?: string }> {
    if (!request.user) {
      return { success: false, error: 'Authentication required' };
    }

    if (route.authentication.roles.length > 0) {
      const hasRequiredRole = route.authentication.roles.some(role => 
        request.user!.roles.includes(role)
      );
      
      if (!hasRequiredRole) {
        return { success: false, error: 'Insufficient permissions' };
      }
    }

    return { success: true };
  }

  private async checkRateLimit(request: GatewayRequest, route: GatewayRoute): Promise<{ success: boolean }> {
    const key = `${request.method}:${request.path}:${request.user?.id || 'anonymous'}`;
    
    try {
      const result = await this.rateLimitService.checkRateLimit({
        ...request,
        ip: request.headers['x-forwarded-for'] || 'unknown'
      }, {
        windowMs: route.rateLimit.window,
        maxRequests: route.rateLimit.requests,
        keyGenerator: () => key
      });

      return { success: result.success };
    } catch (error) {
      this.logger.error('Rate limit check failed:', error);
      return { success: true }; // Fail open
    }
  }

  private async checkCache(request: GatewayRequest, route: GatewayRoute): Promise<GatewayResponse | null> {
    const cacheKey = this.generateCacheKey(request, route);
    
    try {
      const cached = await this.cacheService.get<GatewayResponse>(cacheKey);
      if (cached) {
        this.stats.cacheHitRate = (this.stats.cacheHitRate + 1) / (this.stats.totalRequests + 1);
        return cached;
      }
    } catch (error) {
      this.logger.error('Cache check failed:', error);
    }

    return null;
  }

  private async cacheResponse(request: GatewayRequest, route: GatewayRoute, response: GatewayResponse): Promise<void> {
    const cacheKey = this.generateCacheKey(request, route);
    
    try {
      await this.cacheService.set(cacheKey, response, { ttl: this.config.cacheTTL });
    } catch (error) {
      this.logger.error('Cache set failed:', error);
    }
  }

  private generateCacheKey(request: GatewayRequest, route: GatewayRoute): string {
    const key = `gateway:${route.method}:${request.path}:${JSON.stringify(request.query)}`;
    return key;
  }

  private async processRequest(request: GatewayRequest, route: GatewayRoute): Promise<{ status: number; headers: Record<string, string>; body: any }> {
    const timeout = route.timeout || this.config.timeout;
    const retries = route.retries || this.config.retries;

    // Apply request transformation
    let processedRequest = request;
    if (route.transformation.request) {
      processedRequest = route.transformation.request(request);
    }

    // Make HTTP request to target service
    const result = await this.makeHttpRequest(processedRequest, route, timeout, retries);

    // Apply response transformation
    if (route.transformation.response) {
      result.body = route.transformation.response(result.body);
    }

    return result;
  }

  private async makeHttpRequest(request: GatewayRequest, route: GatewayRoute, timeout: number, retries: number): Promise<{ status: number; headers: Record<string, string>; body: any }> {
    // This is a simplified HTTP client implementation
    // In production, you'd use a proper HTTP client like axios or got
    
    try {
      // Simulate HTTP request
      const response = await this.simulateHttpRequest(request, route, timeout);
      
      return {
        status: response.status,
        headers: response.headers,
        body: response.body
      };
    } catch (error) {
      if (retries > 0) {
        this.logger.warn(`Request failed, retrying... (${retries} retries left)`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        return this.makeHttpRequest(request, route, timeout, retries - 1);
      }
      
      throw error;
    }
  }

  private async simulateHttpRequest(request: GatewayRequest, route: GatewayRoute, timeout: number): Promise<{ status: number; headers: Record<string, string>; body: any }> {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, Math.random() * 100 + 50));

    // Simulate response based on route
    const responses = {
      'GET:/api/users': {
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: { users: [{ id: 1, name: 'John' }, { id: 2, name: 'Jane' }] }
      },
      'POST:/api/users': {
        status: 201,
        headers: { 'content-type': 'application/json' },
        body: { id: 3, name: 'New User', created: true }
      },
      'GET:/api/products': {
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: { products: [{ id: 1, name: 'Product 1' }, { id: 2, name: 'Product 2' }] }
      }
    };

    const key = `${request.method}:${route.path}`;
    const defaultResponse = {
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: { message: 'Success', timestamp: new Date().toISOString() }
    };

    return responses[key as keyof typeof responses] || defaultResponse;
  }

  private updateCircuitBreaker(route: GatewayRoute, isFailure: boolean): void {
    const key = `${route.method}:${route.path}`;
    const state = this.circuitBreakers.get(key);
    
    if (!state) return;

    if (isFailure) {
      state.failures++;
      state.lastFailureTime = new Date();

      if (state.failures >= route.circuitBreaker.threshold) {
        state.state = 'open';
        state.nextAttemptTime = new Date(Date.now() + route.circuitBreaker.timeout);
        this.stats.circuitBreakerTrips++;
        this.logger.warn('Circuit breaker opened', { route: key });
      }
    } else {
      state.successCount++;
      state.failures = Math.max(0, state.failures - 1);

      if (state.state === 'half-open' && state.successCount >= 3) {
        state.state = 'closed';
        state.successCount = 0;
        this.logger.info('Circuit breaker closed', { route: key });
      }
    }
  }

  private updateStats(request: GatewayRequest, response: GatewayResponse): void {
    this.stats.totalRequests++;
    
    if (response.status < 400) {
      this.stats.successfulRequests++;
    } else {
      this.stats.failedRequests++;
      const errorType = `${response.status}`;
      this.stats.errorsByType[errorType] = (this.stats.errorsByType[errorType] || 0) + 1;
    }

    // Update average response time
    const totalTime = this.stats.averageResponseTime * (this.stats.totalRequests - 1) + response.duration;
    this.stats.averageResponseTime = totalTime / this.stats.totalRequests;

    // Update top routes
    const routeKey = `${request.method}:${request.path}`;
    const existingRoute = this.stats.topRoutes.find(r => r.path === routeKey);
    
    if (existingRoute) {
      existingRoute.requests++;
      existingRoute.averageTime = (existingRoute.averageTime + response.duration) / 2;
    } else {
      this.stats.topRoutes.push({
        path: routeKey,
        requests: 1,
        averageTime: response.duration
      });
    }

    // Keep only top 10 routes
    this.stats.topRoutes.sort((a, b) => b.requests - a.requests);
    this.stats.topRoutes = this.stats.topRoutes.slice(0, 10);

    // Calculate requests per second
    this.stats.requestsPerSecond = this.calculateRequestsPerSecond();
  }

  private calculateRequestsPerSecond(): number {
    // This would typically use a sliding window approach
    // For simplicity, we'll use a basic calculation
    return this.stats.totalRequests / (Date.now() / 1000);
  }

  // Public API methods
  getStats(): GatewayStats {
    return { ...this.stats };
  }

  getRoutes(): GatewayRoute[] {
    return Array.from(this.routes.values());
  }

  addRoute(route: GatewayRoute): void {
    const key = `${route.method}:${route.path}`;
    this.routes.set(key, route);
    
    if (route.circuitBreaker.enabled) {
      this.circuitBreakers.set(key, {
        state: 'closed',
        failures: 0,
        lastFailureTime: new Date(),
        nextAttemptTime: new Date(),
        successCount: 0
      });
    }

    this.logger.info('Route added', { route: key });
  }

  removeRoute(method: string, path: string): void {
    const key = `${method}:${path}`;
    this.routes.delete(key);
    this.circuitBreakers.delete(key);
    this.logger.info('Route removed', { route: key });
  }

  updateRoute(route: GatewayRoute): void {
    const key = `${route.method}:${route.path}`;
    this.routes.set(key, route);
    this.logger.info('Route updated', { route: key });
  }

  getCircuitBreakerStates(): Map<string, CircuitBreakerState> {
    return new Map(this.circuitBreakers);
  }

  resetCircuitBreaker(method: string, path: string): void {
    const key = `${method}:${path}`;
    const state = this.circuitBreakers.get(key);
    
    if (state) {
      state.state = 'closed';
      state.failures = 0;
      state.successCount = 0;
      this.logger.info('Circuit breaker reset', { route: key });
    }
  }

  async clearCache(): Promise<void> {
    this.requestCache.clear();
    this.logger.info('Gateway cache cleared');
  }

  async healthCheck(): Promise<{
    healthy: boolean;
    isRunning: boolean;
    routes: number;
    circuitBreakers: {
      total: number;
      open: number;
      closed: number;
      halfOpen: number;
    };
    stats: GatewayStats;
  }> {
    const circuitBreakers = Array.from(this.circuitBreakers.values());
    const open = circuitBreakers.filter(cb => cb.state === 'open').length;
    const closed = circuitBreakers.filter(cb => cb.state === 'closed').length;
    const halfOpen = circuitBreakers.filter(cb => cb.state === 'half-open').length;

    return {
      healthy: this.isRunning && open === 0,
      isRunning: this.isRunning,
      routes: this.routes.size,
      circuitBreakers: {
        total: circuitBreakers.length,
        open,
        closed,
        halfOpen
      },
      stats: this.stats
    };
  }
}

export default APIGatewayService;
