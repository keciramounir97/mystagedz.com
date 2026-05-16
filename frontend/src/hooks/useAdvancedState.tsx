import { useState, useEffect, useCallback, useRef } from 'react';
import { debounce, throttle } from 'lodash-es';

interface AdvancedStateOptions<T> {
  initialValue?: T;
  debounceMs?: number;
  throttleMs?: number;
  persistKey?: string;
  validator?: (value: T) => boolean;
  onValueChange?: (value: T, prevValue: T) => void;
  onError?: (error: Error) => void;
}

interface UseAdvancedStateReturn<T> {
  value: T;
  setValue: (value: T | ((prev: T) => T)) => void;
  reset: () => void;
  isDirty: boolean;
  isValid: boolean;
  isLoading: boolean;
  error: string | null;
  commit: () => void;
  rollback: () => void;
}

export function useAdvancedState<T>(
  options: AdvancedStateOptions<T> = {}
): UseAdvancedStateReturn<T> {
  const {
    initialValue,
    debounceMs = 300,
    throttleMs = 100,
    persistKey,
    validator,
    onValueChange,
    onError
  } = options;

  // Get initial value from localStorage if persistKey is provided
  const getInitialValue = useCallback((): T => {
    if (persistKey) {
      try {
        const stored = localStorage.getItem(persistKey);
        if (stored) {
          return JSON.parse(stored);
        }
      } catch (error) {
        onError?.(error as Error);
      }
    }
    return initialValue as T;
  }, [persistKey, initialValue, onError]);

  const [value, setValueState] = useState<T>(getInitialValue());
  const [initialValueState] = useState<T>(getInitialValue());
  const [isDirty, setIsDirty] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<T[]>([getInitialValue()]);
  const historyIndex = useRef(0);

  // Validation
  const isValid = validator ? validator(value) : true;

  // Debounced setter
  const debouncedSetValue = useCallback(
    debounce((newValue: T) => {
      setValueState(newValue);
      setIsLoading(false);
    }, debounceMs),
    [debounceMs]
  );

  // Throttled change handler
  const throttledChangeHandler = useCallback(
    throttle((newValue: T, prevValue: T) => {
      onValueChange?.(newValue, prevValue);
    }, throttleMs),
    [throttleMs, onValueChange]
  );

  // Persist to localStorage
  const persistValue = useCallback((val: T) => {
    if (persistKey) {
      try {
        localStorage.setItem(persistKey, JSON.stringify(val));
      } catch (error) {
        onError?.(error as Error);
      }
    }
  }, [persistKey, onError]);

  // Main setter function
  const setValue = useCallback((newValue: T | ((prev: T) => T)) => {
    try {
      setIsLoading(true);
      setError(null);

      const currentValue = newValue instanceof Function ? newValue(value) : newValue;
      
      // Validation
      if (validator && !validator(currentValue)) {
        throw new Error('Invalid value');
      }

      // Update history for rollback
      const newHistory = history.slice(0, historyIndex.current + 1);
      newHistory.push(currentValue);
      setHistory(newHistory);
      historyIndex.current = newHistory.length - 1;

      // Check if value changed
      if (JSON.stringify(currentValue) !== JSON.stringify(value)) {
        setIsDirty(true);
        throttledChangeHandler(currentValue, value);
        
        // Use debounced setter for performance
        debouncedSetValue(currentValue);
        
        // Persist immediately if no debounce
        if (debounceMs === 0) {
          persistValue(currentValue);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      setIsLoading(false);
      onError?.(err instanceof Error ? err : new Error('Unknown error'));
    }
  }, [value, validator, debouncedSetValue, throttledChangeHandler, persistValue, debounceMs, onError]);

  // Reset to initial value
  const reset = useCallback(() => {
    setValue(initialValueState);
    setIsDirty(false);
    setError(null);
  }, [initialValueState, setValue]);

  // Commit changes (persist and mark as clean)
  const commit = useCallback(() => {
    persistValue(value);
    setIsDirty(false);
    setError(null);
  }, [value, persistValue]);

  // Rollback to previous value
  const rollback = useCallback(() => {
    if (historyIndex.current > 0) {
      historyIndex.current -= 1;
      const previousValue = history[historyIndex.current];
      setValueState(previousValue);
      setIsDirty(true);
    }
  }, [history]);

  // Auto-persist on unmount if dirty
  useEffect(() => {
    return () => {
      if (isDirty && persistKey) {
        persistValue(value);
      }
    };
  }, [isDirty, persistKey, value, persistValue]);

  return {
    value,
    setValue,
    reset,
    isDirty,
    isValid,
    isLoading,
    error,
    commit,
    rollback
  };
}

// Hook for managing arrays with advanced features
export function useAdvancedArrayState<T>(
  options: AdvancedStateOptions<T[]> = {}
) {
  const {
    initialValue = [],
    debounceMs = 300,
    persistKey,
    validator,
    onValueChange,
    onError
  } = options;

  const arrayState = useAdvancedState<T[]>({
    initialValue,
    debounceMs,
    persistKey,
    validator: (arr) => Array.isArray(arr),
    onValueChange,
    onError
  });

  const addItem = useCallback((item: T) => {
    arrayState.setValue(prev => [...prev, item]);
  }, [arrayState]);

  const removeItem = useCallback((index: number) => {
    arrayState.setValue(prev => prev.filter((_, i) => i !== index));
  }, [arrayState]);

  const updateItem = useCallback((index: number, item: T) => {
    arrayState.setValue(prev => {
      const newArray = [...prev];
      newArray[index] = item;
      return newArray;
    });
  }, [arrayState]);

  const moveItem = useCallback((fromIndex: number, toIndex: number) => {
    arrayState.setValue(prev => {
      const newArray = [...prev];
      const [movedItem] = newArray.splice(fromIndex, 1);
      newArray.splice(toIndex, 0, movedItem);
      return newArray;
    });
  }, [arrayState]);

  const clearItems = useCallback(() => {
    arrayState.setValue([]);
  }, [arrayState]);

  return {
    ...arrayState,
    items: arrayState.value,
    addItem,
    removeItem,
    updateItem,
    moveItem,
    clearItems
  };
}

// Hook for managing object state with deep updates
export function useAdvancedObjectState<T extends Record<string, any>>(
  options: AdvancedStateOptions<T> = {}
) {
  const objectState = useAdvancedState<T>(options);

  const updateField = useCallback(<K extends keyof T>(field: K, value: T[K]) => {
    objectState.setValue(prev => ({
      ...prev,
      [field]: value
    }));
  }, [objectState]);

  const updateFields = useCallback((updates: Partial<T>) => {
    objectState.setValue(prev => ({
      ...prev,
      ...updates
    }));
  }, [objectState]);

  const removeField = useCallback(<K extends keyof T>(field: K) => {
    objectState.setValue(prev => {
      const { [field]: removed, ...rest } = prev;
      return rest as T;
    });
  }, [objectState]);

  const clearFields = useCallback(() => {
    objectState.setValue({} as T);
  }, [objectState]);

  return {
    ...objectState,
    updateField,
    updateFields,
    removeField,
    clearFields
  };
}

// Hook for managing paginated data
export function usePaginatedState<T>(
  options: AdvancedStateOptions<T[]> & { pageSize?: number } = {}
) {
  const { pageSize = 10, ...stateOptions } = options;
  const arrayState = useAdvancedArrayState<T>(stateOptions);
  
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const totalPages = Math.ceil(totalItems / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentPageItems = arrayState.items.slice(startIndex, endIndex);

  const goToPage = useCallback((page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  }, [totalPages]);

  const nextPage = useCallback(() => {
    goToPage(currentPage + 1);
  }, [currentPage, goToPage]);

  const prevPage = useCallback(() => {
    goToPage(currentPage - 1);
  }, [currentPage, goToPage]);

  const setItems = useCallback((items: T[]) => {
    arrayState.setValue(items);
    setTotalItems(items.length);
    setCurrentPage(1);
  }, [arrayState]);

  return {
    ...arrayState,
    currentPage,
    totalPages,
    totalItems,
    pageSize,
    items: currentPageItems,
    goToPage,
    nextPage,
    prevPage,
    setItems,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1
  };
}

export default useAdvancedState;
