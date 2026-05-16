import { useEffect, useRef, useCallback } from 'react';

interface PerformanceMetrics {
  pageLoadTime: number;
  firstContentfulPaint: number;
  largestContentfulPaint: number;
  firstInputDelay: number;
  cumulativeLayoutShift: number;
  timeToInteractive: number;
  memoryUsage: number;
  connectionType: string;
  deviceInfo: DeviceInfo;
}

interface DeviceInfo {
  userAgent: string;
  platform: string;
  language: string;
  screenResolution: string;
  viewportSize: string;
  pixelRatio: number;
  hardwareConcurrency: number;
  deviceMemory: number;
}

interface PerformanceEvent {
  type: 'navigation' | 'interaction' | 'error' | 'custom';
  name: string;
  value: number;
  timestamp: number;
  metadata?: Record<string, any>;
}

export const usePerformanceMonitor = () => {
  const metricsRef = useRef<PerformanceMetrics | null>(null);
  const eventsRef = useRef<PerformanceEvent[]>([]);
  const observerRef = useRef<PerformanceObserver | null>(null);

  const getDeviceInfo = (): DeviceInfo => {
    return {
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      language: navigator.language,
      screenResolution: `${screen.width}x${screen.height}`,
      viewportSize: `${window.innerWidth}x${window.innerHeight}`,
      pixelRatio: window.devicePixelRatio,
      hardwareConcurrency: navigator.hardwareConcurrency || 0,
      deviceMemory: (navigator as any).deviceMemory || 0
    };
  };

  const measurePageLoad = useCallback(() => {
    if (!performance.timing) return 0;
    
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    return navigation.loadEventEnd - navigation.navigationStart;
  }, []);

  const measureFirstContentfulPaint = useCallback(() => {
    const paintEntries = performance.getEntriesByType('paint') as PerformancePaintTiming[];
    const fcpEntry = paintEntries.find(entry => entry.name === 'first-contentful-paint');
    return fcpEntry ? fcpEntry.startTime : 0;
  }, []);

  const measureLargestContentfulPaint = useCallback(() => {
    return new Promise<number>((resolve) => {
      if (!('PerformanceObserver' in window)) {
        resolve(0);
        return;
      }

      const observer = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const lastEntry = entries[entries.length - 1] as any;
        resolve(lastEntry.startTime);
      });

      observer.observe({ entryTypes: ['largest-contentful-paint'] });
      
      // Fallback after 5 seconds
      setTimeout(() => {
        observer.disconnect();
        resolve(0);
      }, 5000);
    });
  }, []);

  const measureFirstInputDelay = useCallback(() => {
    return new Promise<number>((resolve) => {
      if (!('PerformanceObserver' in window)) {
        resolve(0);
        return;
      }

      const observer = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const firstEntry = entries[0] as any;
        resolve(firstEntry.processingStart - firstEntry.startTime);
      });

      observer.observe({ entryTypes: ['first-input'] });
      
      // Fallback after 5 seconds
      setTimeout(() => {
        observer.disconnect();
        resolve(0);
      }, 5000);
    });
  }, []);

  const measureCumulativeLayoutShift = useCallback(() => {
    return new Promise<number>((resolve) => {
      if (!('PerformanceObserver' in window)) {
        resolve(0);
        return;
      }

      let clsValue = 0;
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!(entry as any).hadRecentInput) {
            clsValue += (entry as any).value;
          }
        }
      });

      observer.observe({ entryTypes: ['layout-shift'] });
      
      // Return final CLS after page load
      setTimeout(() => {
        observer.disconnect();
        resolve(clsValue);
      }, 5000);
    });
  }, []);

  const measureTimeToInteractive = useCallback(() => {
    if (!performance.timing) return 0;
    
    const timing = performance.timing;
    return timing.domInteractive - timing.navigationStart;
  }, []);

  const measureMemoryUsage = useCallback(() => {
    if ('memory' in performance) {
      const memory = (performance as any).memory;
      return memory.usedJSHeapSize / 1024 / 1024; // Convert to MB
    }
    return 0;
  }, []);

  const getConnectionType = useCallback(() => {
    if ('connection' in navigator) {
      const connection = (navigator as any).connection;
      return connection.effectiveType || 'unknown';
    }
    return 'unknown';
  }, []);

  const collectMetrics = useCallback(async () => {
    const deviceInfo = getDeviceInfo();
    const pageLoadTime = measurePageLoad();
    const firstContentfulPaint = measureFirstContentfulPaint();
    const largestContentfulPaint = await measureLargestContentfulPaint();
    const firstInputDelay = await measureFirstInputDelay();
    const cumulativeLayoutShift = await measureCumulativeLayoutShift();
    const timeToInteractive = measureTimeToInteractive();
    const memoryUsage = measureMemoryUsage();
    const connectionType = getConnectionType();

    const metrics: PerformanceMetrics = {
      pageLoadTime,
      firstContentfulPaint,
      largestContentfulPaint,
      firstInputDelay,
      cumulativeLayoutShift,
      timeToInteractive,
      memoryUsage,
      connectionType,
      deviceInfo
    };

    metricsRef.current = metrics;
    return metrics;
  }, [
    getDeviceInfo,
    measurePageLoad,
    measureFirstContentfulPaint,
    measureLargestContentfulPaint,
    measureFirstInputDelay,
    measureCumulativeLayoutShift,
    measureTimeToInteractive,
    measureMemoryUsage,
    getConnectionType
  ]);

  const trackEvent = useCallback((event: Omit<PerformanceEvent, 'timestamp'>) => {
    const performanceEvent: PerformanceEvent = {
      ...event,
      timestamp: Date.now()
    };
    
    eventsRef.current.push(performanceEvent);
    
    // Keep only last 100 events
    if (eventsRef.current.length > 100) {
      eventsRef.current = eventsRef.current.slice(-100);
    }
  }, []);

  const trackPageView = useCallback((pageName: string) => {
    trackEvent({
      type: 'navigation',
      name: 'page_view',
      value: 1,
      metadata: { page: pageName, url: window.location.href }
    });
  }, [trackEvent]);

  const trackInteraction = useCallback((interactionName: string, duration?: number) => {
    trackEvent({
      type: 'interaction',
      name: interactionName,
      value: duration || 0,
      metadata: { timestamp: Date.now() }
    });
  }, [trackEvent]);

  const trackError = useCallback((error: Error, context?: Record<string, any>) => {
    trackEvent({
      type: 'error',
      name: error.name,
      value: 1,
      metadata: {
        message: error.message,
        stack: error.stack,
        context
      }
    });
  }, [trackEvent]);

  const getPerformanceScore = useCallback((metrics: PerformanceMetrics): number => {
    // Calculate a performance score (0-100)
    let score = 100;
    
    // FCP penalty (ideal < 1.8s)
    if (metrics.firstContentfulPaint > 1800) {
      score -= Math.min(30, (metrics.firstContentfulPaint - 1800) / 100);
    }
    
    // LCP penalty (ideal < 2.5s)
    if (metrics.largestContentfulPaint > 2500) {
      score -= Math.min(25, (metrics.largestContentfulPaint - 2500) / 100);
    }
    
    // FID penalty (ideal < 100ms)
    if (metrics.firstInputDelay > 100) {
      score -= Math.min(20, (metrics.firstInputDelay - 100) / 10);
    }
    
    // CLS penalty (ideal < 0.1)
    if (metrics.cumulativeLayoutShift > 0.1) {
      score -= Math.min(25, metrics.cumulativeLayoutShift * 100);
    }
    
    return Math.max(0, Math.round(score));
  }, []);

  const getPerformanceGrade = useCallback((score: number): 'A' | 'B' | 'C' | 'D' | 'F' => {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    return 'F';
  }, []);

  const sendMetricsToAnalytics = useCallback(async (metrics: PerformanceMetrics) => {
    // In production, send to analytics service
    if (process.env.NODE_ENV === 'production') {
      try {
        const response = await fetch('/api/analytics/performance', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            metrics,
            events: eventsRef.current,
            timestamp: Date.now()
          })
        });
        
        if (!response.ok) {
          console.error('Failed to send performance metrics');
        }
      } catch (error) {
        console.error('Error sending performance metrics:', error);
      }
    } else {
      // Development: log to console
      console.log('Performance Metrics:', metrics);
      console.log('Performance Events:', eventsRef.current);
    }
  }, []);

  useEffect(() => {
    // Collect metrics after page load
    const timer = setTimeout(async () => {
      const metrics = await collectMetrics();
      const score = getPerformanceScore(metrics);
      const grade = getPerformanceGrade(score);
      
      console.log(`Performance Score: ${score} (${grade})`);
      
      // Send metrics to analytics
      sendMetricsToAnalytics(metrics);
      
      // Track performance event
      trackEvent({
        type: 'custom',
        name: 'performance_score',
        value: score,
        metadata: { grade }
      });
    }, 2000);

    return () => clearTimeout(timer);
  }, [collectMetrics, getPerformanceScore, getPerformanceGrade, sendMetricsToAnalytics, trackEvent]);

  // Track page unload
  useEffect(() => {
    const handleUnload = () => {
      if (metricsRef.current) {
        // Send final metrics
        sendMetricsToAnalytics(metricsRef.current);
      }
    };

    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
  }, [sendMetricsToAnalytics]);

  return {
    metrics: metricsRef.current,
    events: eventsRef.current,
    collectMetrics,
    trackEvent,
    trackPageView,
    trackInteraction,
    trackError,
    getPerformanceScore,
    getPerformanceGrade,
    sendMetricsToAnalytics
  };
};

// Performance monitoring hook for React components
export const useComponentPerformance = (componentName: string) => {
  const renderStartTime = useRef<number>(Date.now());
  const renderCount = useRef<number>(0);
  const { trackInteraction } = usePerformanceMonitor();

  useEffect(() => {
    renderCount.current += 1;
    const renderTime = Date.now() - renderStartTime.current;
    
    trackInteraction(`${componentName}_render`, renderTime);
    
    renderStartTime.current = Date.now();
  });

  return {
    renderCount: renderCount.current,
    lastRenderTime: Date.now() - renderStartTime.current
  };
};

export default usePerformanceMonitor;
