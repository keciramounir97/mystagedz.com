import { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'react-hot-toast';
import { apiBase } from '../lib/api';

interface FetchOptions<T> {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers?: Record<string, string>;
  body?: any;
  cache?: boolean;
  cacheTime?: number;
  retry?: number;
  retryDelay?: number;
  timeout?: number;
  onSuccess?: (data: T) => void;
  onError?: (error: Error) => void;
  transform?: (data: any) => T;
  validate?: (data: T) => boolean;
}

interface UseAdvancedFetchReturn<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  mutate: (newData: T) => void;
  invalidate: () => void;
  cancel: () => void;
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiry: number;
}

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  message?: string;
  error?: string;
}

// Simple in-memory cache
const cache = new Map<string, CacheEntry<any>>();

// Cleanup expired cache entries
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of Array.from(cache.entries())) {
    if (now > entry.expiry) {
      cache.delete(key);
    }
  }
}, 60000); // Cleanup every minute

export function useAdvancedFetch<T>(
  url: string,
  options: FetchOptions<T> = {}
): UseAdvancedFetchReturn<T> {
  const {
    method = 'GET',
    headers = {},
    body,
    cache: shouldCache = true,
    cacheTime = 300000, // 5 minutes
    retry = 3,
    retryDelay = 1000,
    timeout = 10000,
    onSuccess,
    onError,
    transform,
    validate
  } = options;

  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const abortControllerRef = useRef<AbortController | null>(null);
  const retryCountRef = useRef(0);
  const lastFetchRef = useRef<string>('');

  const resolveUrl = useCallback((targetUrl: string) => {
    if (/^https?:\/\//i.test(targetUrl)) return targetUrl;
    if (targetUrl.startsWith('/api/')) return targetUrl;
    if (targetUrl === '/api') return targetUrl;
    if (targetUrl.startsWith('/')) return `${apiBase}${targetUrl}`;
    return `${apiBase}/${targetUrl}`;
  }, []);

  // Generate cache key
  const getCacheKey = useCallback(() => {
    return `${method}:${url}:${JSON.stringify(body)}`;
  }, [method, url, body]);

  // Check cache
  const getCachedData = useCallback((): T | null => {
    if (!shouldCache) return null;
    
    const key = getCacheKey();
    const cached = cache.get(key);
    
    if (cached && Date.now() < cached.expiry) {
      return cached.data;
    }
    
    return null;
  }, [shouldCache, getCacheKey]);

  // Set cache
  const setCacheData = useCallback((dataToCache: T) => {
    if (!shouldCache) return;
    
    const key = getCacheKey();
    cache.set(key, {
      data: dataToCache,
      timestamp: Date.now(),
      expiry: Date.now() + cacheTime
    });
  }, [shouldCache, getCacheKey, cacheTime]);

  // Perform fetch with retry logic
  const performFetch = useCallback(async (retryAttempt = 0): Promise<T> => {
    // Cancel previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    try {
      setLoading(true);
      setError(null);

      const fetchOptions: RequestInit = {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...headers
        },
        signal
      };

      const token = localStorage.getItem('token');
      if (token && !(fetchOptions.headers as Record<string, string>).Authorization) {
        (fetchOptions.headers as Record<string, string>).Authorization = `Bearer ${token}`;
      }

      if (body && method !== 'GET') {
        fetchOptions.body = JSON.stringify(body);
      }

      // Add timeout
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Request timeout')), timeout);
      });

      const fetchPromise = fetch(resolveUrl(url), fetchOptions);
      const response = await Promise.race([fetchPromise, timeoutPromise]);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      let responseData = await response.json();
      const envelope = responseData as ApiEnvelope<T>;
      if (envelope && typeof envelope === 'object' && 'success' in envelope) {
        if (envelope.success === false) {
          throw new Error(envelope.message || envelope.error || `HTTP ${response.status}: ${response.statusText}`);
        }
        responseData = envelope.data ?? responseData;
      }

      // Transform data if needed
      if (transform) {
        responseData = transform(responseData);
      }

      // Validate data if needed
      if (validate && !validate(responseData)) {
        throw new Error('Data validation failed');
      }

      // Cache the response
      setCacheData(responseData);

      // Reset retry count on success
      retryCountRef.current = 0;

      return responseData;
    } catch (err) {
      const error = err as Error;

      // Retry logic
      if (retryAttempt < retry && !error.message.includes('abort')) {
        retryCountRef.current++;
        
        // Exponential backoff
        const delay = retryDelay * Math.pow(2, retryAttempt);
        await new Promise(resolve => setTimeout(resolve, delay));
        
        return performFetch(retryAttempt + 1);
      }

      throw error;
    } finally {
      setLoading(false);
    }
  }, [url, method, headers, body, timeout, retry, retryDelay, transform, validate, setCacheData]);

  // Main fetch function
  const fetchData = useCallback(async () => {
    const currentFetchKey = getCacheKey();
    
    // Avoid duplicate requests
    if (lastFetchRef.current === currentFetchKey && loading) {
      return;
    }

    // Check cache first
    const cachedData = getCachedData();
    if (cachedData) {
      setData(cachedData);
      onSuccess?.(cachedData);
      return;
    }

    lastFetchRef.current = currentFetchKey;

    try {
      const result = await performFetch();
      setData(result);
      onSuccess?.(result);
    } catch (err) {
      const error = err as Error;
      setError(error.message);
      onError?.(error);
      toast.error(`Fetch failed: ${error.message}`);
    }
  }, [getCacheKey, getCachedData, performFetch, onSuccess, onError, loading]);

  // Refetch function
  const refetch = useCallback(async () => {
    // Clear cache for this request
    const key = getCacheKey();
    cache.delete(key);
    
    await fetchData();
  }, [getCacheKey, fetchData]);

  // Mutate function (optimistic updates)
  const mutate = useCallback((newData: T) => {
    // Optimistically update UI
    setData(newData);
    setCacheData(newData);
    
    // Optionally refetch to ensure consistency
    setTimeout(() => {
      refetch();
    }, 100);
  }, [refetch, setCacheData]);

  // Invalidate cache
  const invalidate = useCallback(() => {
    const key = getCacheKey();
    cache.delete(key);
    setData(null);
  }, [getCacheKey]);

  // Cancel request
  const cancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancel();
    };
  }, [cancel]);

  return {
    data,
    loading,
    error,
    refetch,
    mutate,
    invalidate,
    cancel
  };
}

// Hook for multiple concurrent requests
export function useConcurrentFetch<T>(
  urls: string[],
  options: FetchOptions<T> = {}
) {
  const [data, setData] = useState<(T | null)[]>(new Array(urls.length).fill(null));
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<(string | null)[]>(new Array(urls.length).fill(null));

  const fetchData = useCallback(async () => {
    setLoading(true);
    setErrors(new Array(urls.length).fill(null));

    try {
      const promises = urls.map(async (url, index) => {
        try {
          const response = await fetch(url, {
            method: options.method || 'GET',
            headers: {
              'Content-Type': 'application/json',
              ...options.headers
            }
          });

          if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
          }

          let result = await response.json();
          if (result && typeof result === 'object' && 'success' in result) {
            result = result.data ?? result;
          }
          
          if (options.transform) {
            result = options.transform(result);
          }

          return { index, data: result, error: null };
        } catch (err) {
          return { 
            index, 
            data: null, 
            error: err instanceof Error ? err.message : 'Unknown error'
          };
        }
      });

      const results = await Promise.all(promises);
      
      const newData = new Array(urls.length).fill(null);
      const newErrors = new Array(urls.length).fill(null);

      results.forEach(({ index, data: resultData, error: resultError }) => {
        if (resultError) {
          newErrors[index] = resultError;
        } else {
          newData[index] = resultData;
        }
      });

      setData(newData);
      setErrors(newErrors);
    } catch (err) {
      console.error('Concurrent fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [urls, options]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    data,
    loading,
    errors,
    refetch: fetchData
  };
}

// Hook for paginated fetching
export function usePaginatedFetch<T>(
  baseUrl: string,
  options: FetchOptions<T[]> & { pageSize?: number } = {}
) {
  const { pageSize = 10, ...fetchOptions } = options;
  
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  
  const url = `${baseUrl}?page=${page}&limit=${pageSize}`;
  
  const { data, loading, error, refetch } = useAdvancedFetch<{
    items: T[];
    total: number;
    page: number;
    totalPages: number;
  }>(url, {
    ...fetchOptions,
    transform: (response) => {
      const transformed = fetchOptions.transform ? fetchOptions.transform(response) : response;
      setTotalPages(transformed.totalPages || Math.ceil(transformed.total / pageSize));
      return transformed;
    },
    onSuccess: (data) => {
      fetchOptions.onSuccess?.(data.items);
    },
    onError: fetchOptions.onError,
    validate: (data) => {
      return fetchOptions.validate ? fetchOptions.validate(data.items) : true;
    }
  });

  const nextPage = useCallback(() => {
    if (page < totalPages) {
      setPage(prev => prev + 1);
    }
  }, [page, totalPages]);

  const prevPage = useCallback(() => {
    if (page > 1) {
      setPage(prev => prev - 1);
    }
  }, [page]);

  const goToPage = useCallback((targetPage: number) => {
    if (targetPage >= 1 && targetPage <= totalPages) {
      setPage(targetPage);
    }
  }, [totalPages]);

  return {
    data: data?.items || [],
    loading,
    error,
    page,
    totalPages,
    totalItems: data?.total || 0,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
    nextPage,
    prevPage,
    goToPage,
    refetch
  };
}

export default useAdvancedFetch;
