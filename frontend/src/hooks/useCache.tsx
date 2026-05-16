import { useState, useEffect, useCallback, useRef } from 'react';

interface CacheItem<T> {
  data: T;
  timestamp: number;
  expiry: number;
  key: string;
}

interface CacheOptions {
  ttl?: number; // Time to live in milliseconds
  maxSize?: number;
  strategy?: 'lru' | 'fifo' | 'lfu';
}

interface UseCacheReturn<T> {
  data: T | null;
  isLoading: boolean;
  error: string | null;
  get: (key: string) => T | null;
  set: (key: string, data: T, options?: CacheOptions) => void;
  remove: (key: string) => void;
  clear: () => void;
  invalidate: (pattern: string | RegExp) => void;
  size: () => number;
  keys: () => string[];
}

// Advanced Cache Hook
export const useCache = <T>(defaultOptions: CacheOptions = {}): UseCacheReturn<T> => {
  const [cache, setCache] = useState<Map<string, CacheItem<T>>>(new Map());
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const accessOrder = useRef<string[]>([]);
  const accessCount = useRef<Map<string, number>>(new Map());

  const defaultTTL = defaultOptions.ttl || 5 * 60 * 1000; // 5 minutes
  const maxSize = defaultOptions.maxSize || 100;
  const strategy = defaultOptions.strategy || 'lru';

  const isExpired = useCallback((item: CacheItem<T>): boolean => {
    return Date.now() > item.timestamp + item.expiry;
  }, []);

  const evictItem = useCallback(() => {
    if (cache.size >= maxSize) {
      let keyToRemove: string | null = null;

      switch (strategy) {
        case 'lru':
          keyToRemove = accessOrder.current[0];
          break;
        case 'fifo':
          keyToRemove = cache.keys().next().value;
          break;
        case 'lfu':
          let minCount = Infinity;
          for (const [key, count] of accessCount.current) {
            if (count < minCount) {
              minCount = count;
              keyToRemove = key;
            }
          }
          break;
      }

      if (keyToRemove) {
        setCache(prev => {
          const newCache = new Map(prev);
          newCache.delete(keyToRemove);
          return newCache;
        });
        accessOrder.current = accessOrder.current.filter(k => k !== keyToRemove);
        accessCount.current.delete(keyToRemove);
      }
    }
  }, [cache.size, maxSize, strategy]);

  const get = useCallback((key: string): T | null => {
    const item = cache.get(key);
    
    if (!item) {
      return null;
    }

    if (isExpired(item)) {
      remove(key);
      return null;
    }

    // Update access tracking for LRU and LFU
    accessOrder.current = accessOrder.current.filter(k => k !== key);
    accessOrder.current.push(key);
    
    const currentCount = accessCount.current.get(key) || 0;
    accessCount.current.set(key, currentCount + 1);

    return item.data;
  }, [cache, isExpired]);

  const set = useCallback((key: string, data: T, options: CacheOptions = {}) => {
    const ttl = options.ttl || defaultTTL;
    const expiry = options.expiry || ttl;

    const newItem: CacheItem<T> = {
      data,
      timestamp: Date.now(),
      expiry,
      key
    };

    setCache(prev => {
      const newCache = new Map(prev);
      newCache.set(key, newItem);
      
      // Evict if necessary
      if (newCache.size > maxSize) {
        evictItem();
      }
      
      return newCache;
    });

    // Update access tracking
    accessOrder.current = accessOrder.current.filter(k => k !== key);
    accessOrder.current.push(key);
    accessCount.current.set(key, 1);
  }, [defaultTTL, maxSize, evictItem]);

  const remove = useCallback((key: string) => {
    setCache(prev => {
      const newCache = new Map(prev);
      newCache.delete(key);
      return newCache;
    });
    accessOrder.current = accessOrder.current.filter(k => k !== key);
    accessCount.current.delete(key);
  }, []);

  const clear = useCallback(() => {
    setCache(new Map());
    accessOrder.current = [];
    accessCount.current = new Map();
  }, []);

  const invalidate = useCallback((pattern: string | RegExp) => {
    const keysToRemove: string[] = [];
    
    cache.forEach((_, key) => {
      if (typeof pattern === 'string') {
        if (key.includes(pattern)) {
          keysToRemove.push(key);
        }
      } else {
        if (pattern.test(key)) {
          keysToRemove.push(key);
        }
      }
    });

    keysToRemove.forEach(key => remove(key));
  }, [cache, remove]);

  const size = useCallback(() => cache.size, [cache]);

  const keys = useCallback(() => Array.from(cache.keys()), [cache]);

  // Cleanup expired items periodically
  useEffect(() => {
    const interval = setInterval(() => {
      const expiredKeys: string[] = [];
      cache.forEach((item, key) => {
        if (isExpired(item)) {
          expiredKeys.push(key);
        }
      });
      expiredKeys.forEach(key => remove(key));
    }, 60000); // Check every minute

    return () => clearInterval(interval);
  }, [cache, isExpired, remove]);

  return {
    data: null,
    isLoading,
    error,
    get,
    set,
    remove,
    clear,
    invalidate,
    size,
    keys
  };
};

// API Cache Hook
export const useApiCache = <T>(
  fetcher: (key: string) => Promise<T>,
  options: CacheOptions & {
    staleWhileRevalidate?: boolean;
    revalidateOnFocus?: boolean;
    revalidateOnReconnect?: boolean;
  } = {}
) => {
  const { get, set, remove } = useCache<T>(options);
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastFetchTime = useRef<number>(0);

  const {
    staleWhileRevalidate = true,
    revalidateOnFocus = true,
    revalidateOnReconnect = true
  } = options;

  const fetchData = useCallback(async (key: string, force = false) => {
    const now = Date.now();
    const cachedData = get(key);
    
    // Return cached data if available and not forcing refresh
    if (cachedData && !force) {
      setData(cachedData);
      return cachedData;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await fetcher(key);
      set(key, result);
      setData(result);
      lastFetchTime.current = now;
      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [fetcher, get, set]);

  const revalidate = useCallback((key: string) => {
    return fetchData(key, true);
  }, [fetchData]);

  // Revalidate on window focus
  useEffect(() => {
    if (!revalidateOnFocus) return;

    const handleFocus = () => {
      if (Date.now() - lastFetchTime.current > 30000) { // 30 seconds
        // Revalidate if data is stale
      }
    };

    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [revalidateOnFocus]);

  // Revalidate on reconnect
  useEffect(() => {
    if (!revalidateOnReconnect) return;

    const handleOnline = () => {
      // Revalidate when coming back online
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [revalidateOnReconnect]);

  return {
    data,
    isLoading,
    error,
    fetch: fetchData,
    revalidate,
    mutate: (key: string, newData: T) => {
      set(key, newData);
      setData(newData);
    }
  };
};

// Image Cache Hook
export const useImageCache = () => {
  const cache = useCache<HTMLImageElement>({ ttl: 24 * 60 * 60 * 1000 }); // 24 hours

  const preloadImage = useCallback((src: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }, []);

  const getImage = useCallback(async (src: string): Promise<HTMLImageElement> => {
    const cached = cache.get(src);
    if (cached) {
      return cached;
    }

    try {
      const img = await preloadImage(src);
      cache.set(src, img);
      return img;
    } catch (error) {
      throw new Error(`Failed to load image: ${src}`);
    }
  }, [cache, preloadImage]);

  const preloadImages = useCallback(async (srcs: string[]): Promise<HTMLImageElement[]> => {
    const promises = srcs.map(src => getImage(src));
    return Promise.all(promises);
  }, [getImage]);

  return {
    getImage,
    preloadImages,
    clear: cache.clear
  };
};

// Local Storage Cache Hook
export const useLocalStorageCache = <T>(key: string, defaultValue: T, options: CacheOptions = {}) => {
  const [data, setData] = useState<T>(() => {
    try {
      const item = localStorage.getItem(key);
      if (item) {
        const parsed = JSON.parse(item);
        if (parsed.timestamp && parsed.expiry) {
          if (Date.now() < parsed.timestamp + parsed.expiry) {
            return parsed.data;
          } else {
            localStorage.removeItem(key);
          }
        } else {
          return parsed;
        }
      }
    } catch (error) {
      console.error('Error reading from localStorage:', error);
    }
    return defaultValue;
  });

  const setItem = useCallback((value: T, ttl?: number) => {
    try {
      const item = {
        data: value,
        timestamp: Date.now(),
        expiry: ttl || options.ttl || 0
      };
      localStorage.setItem(key, JSON.stringify(item));
      setData(value);
    } catch (error) {
      console.error('Error writing to localStorage:', error);
    }
  }, [key, options.ttl]);

  const removeItem = useCallback(() => {
    try {
      localStorage.removeItem(key);
      setData(defaultValue);
    } catch (error) {
      console.error('Error removing from localStorage:', error);
    }
  }, [key, defaultValue]);

  const clearExpired = useCallback(() => {
    try {
      const item = localStorage.getItem(key);
      if (item) {
        const parsed = JSON.parse(item);
        if (parsed.timestamp && parsed.expiry) {
          if (Date.now() >= parsed.timestamp + parsed.expiry) {
            localStorage.removeItem(key);
            setData(defaultValue);
          }
        }
      }
    } catch (error) {
      console.error('Error clearing expired item:', error);
    }
  }, [key, defaultValue]);

  // Check for expired items on mount
  useEffect(() => {
    clearExpired();
  }, [clearExpired]);

  return {
    data,
    set: setItem,
    remove: removeItem,
    clear: clearExpired
  };
};

// Session Storage Cache Hook
export const useSessionStorageCache = <T>(key: string, defaultValue: T) => {
  const [data, setData] = useState<T>(() => {
    try {
      const item = sessionStorage.getItem(key);
      if (item) {
        return JSON.parse(item);
      }
    } catch (error) {
      console.error('Error reading from sessionStorage:', error);
    }
    return defaultValue;
  });

  const setItem = useCallback((value: T) => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
      setData(value);
    } catch (error) {
      console.error('Error writing to sessionStorage:', error);
    }
  }, [key]);

  const removeItem = useCallback(() => {
    try {
      sessionStorage.removeItem(key);
      setData(defaultValue);
    } catch (error) {
      console.error('Error removing from sessionStorage:', error);
    }
  }, [key, defaultValue]);

  return {
    data,
    set: setItem,
    remove: removeItem
  };
};

// IndexedDB Cache Hook
export const useIndexedDBCache = <T>(dbName: string, storeName: string, version = 1) => {
  const [db, setDb] = useState<IDBDatabase | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const request = indexedDB.open(dbName, version);

    request.onerror = () => {
      setError('Failed to open IndexedDB');
      setIsLoading(false);
    };

    request.onsuccess = () => {
      setDb(request.result);
      setIsLoading(false);
    };

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(storeName)) {
        db.createObjectStore(storeName, { keyPath: 'key' });
      }
    };
  }, [dbName, storeName, version]);

  const get = useCallback(async (key: string): Promise<T | null> => {
    if (!db) return null;

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(key);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const result = request.result;
        if (result && result.timestamp && result.expiry) {
          if (Date.now() < result.timestamp + result.expiry) {
            resolve(result.data);
          } else {
            // Remove expired item
            store.delete(key);
            resolve(null);
          }
        } else {
          resolve(result ? result.data : null);
        }
      };
    });
  }, [db, storeName]);

  const set = useCallback(async (key: string, data: T, ttl?: number) => {
    if (!db) throw new Error('Database not initialized');

    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const item = {
        key,
        data,
        timestamp: Date.now(),
        expiry: ttl || 0
      };

      const request = store.put(item);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }, [db, storeName]);

  const remove = useCallback(async (key: string) => {
    if (!db) throw new Error('Database not initialized');

    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.delete(key);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }, [db, storeName]);

  const clear = useCallback(async () => {
    if (!db) throw new Error('Database not initialized');

    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.clear();

      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }, [db, storeName]);

  return {
    get,
    set,
    remove,
    clear,
    isLoading,
    error
  };
};

export default useCache;
