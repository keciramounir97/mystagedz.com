import { useEffect, useState, useCallback, useRef } from 'react';

interface AccessibilitySettings {
  fontSize: 'small' | 'medium' | 'large' | 'extra-large';
  highContrast: boolean;
  reducedMotion: boolean;
  screenReaderMode: boolean;
  keyboardNavigation: boolean;
  focusVisible: boolean;
  colorBlindness: 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia';
  announcements: boolean;
}

interface UseAccessibilityReturn {
  settings: AccessibilitySettings;
  updateSettings: (settings: Partial<AccessibilitySettings>) => void;
  announce: (message: string, priority?: 'polite' | 'assertive') => void;
  focusElement: (element: HTMLElement | null) => void;
  trapFocus: (container: HTMLElement | null) => () => void;
  skipToContent: () => void;
  getAriaLabel: (label: string, required?: boolean) => string;
  getRoleDescription: (role: string, description?: string) => { role: string; 'aria-label'?: string; 'aria-describedby'?: string };
  isKeyboardUser: boolean;
  visibleFocus: boolean;
}

export const useAccessibility = (): UseAccessibilityReturn => {
  const [settings, setSettings] = useState<AccessibilitySettings>({
    fontSize: 'medium',
    highContrast: false,
    reducedMotion: false,
    screenReaderMode: false,
    keyboardNavigation: true,
    focusVisible: true,
    colorBlindness: 'none',
    announcements: true
  });

  const [isKeyboardUser, setIsKeyboardUser] = useState(false);
  const [visibleFocus, setVisibleFocus] = useState(false);
  const announcementRef = useRef<HTMLDivElement | null>(null);
  const focusTrapRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Detect keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') {
        setIsKeyboardUser(true);
        setVisibleFocus(true);
      }
    };

    const handleMouseDown = () => {
      setIsKeyboardUser(false);
      setVisibleFocus(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, []);

  // Detect reduced motion preference
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setSettings(prev => ({ ...prev, reducedMotion: mediaQuery.matches }));

    const handleChange = (e: MediaQueryListEvent) => {
      setSettings(prev => ({ ...prev, reducedMotion: e.matches }));
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // Detect high contrast preference
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-contrast: high)');
    setSettings(prev => ({ ...prev, highContrast: mediaQuery.matches }));

    const handleChange = (e: MediaQueryListEvent) => {
      setSettings(prev => ({ ...prev, highContrast: e.matches }));
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // Apply accessibility settings to document
  useEffect(() => {
    const root = document.documentElement;
    
    // Apply font size
    root.style.fontSize = {
      small: '14px',
      medium: '16px',
      large: '18px',
      'extra-large': '20px'
    }[settings.fontSize];

    // Apply high contrast
    if (settings.highContrast) {
      root.classList.add('high-contrast');
    } else {
      root.classList.remove('high-contrast');
    }

    // Apply reduced motion
    if (settings.reducedMotion) {
      root.classList.add('reduced-motion');
    } else {
      root.classList.remove('reduced-motion');
    }

    // Apply color blindness filters
    root.style.filter = {
      protanopia: 'url(#protanopia-filter)',
      deuteranopia: 'url(#deuteranopia-filter)',
      tritanopia: 'url(#tritanopia-filter)',
      none: 'none'
    }[settings.colorBlindness];

    // Apply focus visible
    if (settings.focusVisible && isKeyboardUser) {
      root.classList.add('focus-visible');
    } else {
      root.classList.remove('focus-visible');
    }
  }, [settings, isKeyboardUser]);

  const updateSettings = useCallback((newSettings: Partial<AccessibilitySettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
    
    // Save to localStorage
    try {
      localStorage.setItem('accessibility-settings', JSON.stringify({ ...settings, ...newSettings }));
    } catch (error) {
      console.warn('Failed to save accessibility settings:', error);
    }
  }, [settings]);

  // Load settings from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('accessibility-settings');
      if (saved) {
        const parsedSettings = JSON.parse(saved);
        setSettings(prev => ({ ...prev, ...parsedSettings }));
      }
    } catch (error) {
      console.warn('Failed to load accessibility settings:', error);
    }
  }, []);

  // Screen reader announcements
  const announce = useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    if (!settings.announcements) return;

    const announcement = document.createElement('div');
    announcement.setAttribute('aria-live', priority);
    announcement.setAttribute('aria-atomic', 'true');
    announcement.className = 'sr-only';
    announcement.textContent = message;

    document.body.appendChild(announcement);

    setTimeout(() => {
      document.body.removeChild(announcement);
    }, 1000);
  }, [settings.announcements]);

  // Focus management
  const focusElement = useCallback((element: HTMLElement | null) => {
    if (element) {
      element.focus();
      announce(`Focused on ${element.getAttribute('aria-label') || 'element'}`);
    }
  }, []);

  // Focus trap for modals
  const trapFocus = useCallback((container: HTMLElement | null) => {
    if (!container) return () => {};

    // Store current focus
    previousFocusRef.current = document.activeElement as HTMLElement;

    // Get focusable elements
    const focusableElements = container.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );

    if (focusableElements.length === 0) return () => {};

    const firstElement = focusableElements[0] as HTMLElement;
    const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

    // Focus first element
    firstElement.focus();

    const handleTabKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    container.addEventListener('keydown', handleTabKey);

    return () => {
      container.removeEventListener('keydown', handleTabKey);
      // Restore previous focus
      if (previousFocusRef.current) {
        previousFocusRef.current.focus();
      }
    };
  }, []);

  // Skip to content functionality
  const skipToContent = useCallback(() => {
    const mainContent = document.querySelector('main, [role="main"], #main-content');
    if (mainContent) {
      (mainContent as HTMLElement).focus();
      announce('Skipped to main content');
    }
  }, []);

  // Accessibility helpers
  const getAriaLabel = useCallback((label: string, required = false) => {
    return required ? `${label} (required)` : label;
  }, []);

  const getRoleDescription = useCallback((role: string, description?: string) => {
    const result: { role: string; 'aria-label'?: string; 'aria-describedby'?: string } = { role };
    
    if (description) {
      result['aria-describedby'] = `desc-${role}-${Date.now()}`;
    }
    
    return result;
  }, []);

  return {
    settings,
    updateSettings,
    announce,
    focusElement,
    trapFocus,
    skipToContent,
    getAriaLabel,
    getRoleDescription,
    isKeyboardUser,
    visibleFocus
  };
};

// Hook for accessible form validation
export const useAccessibleForm = () => {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [announcedErrors, setAnnouncedErrors] = useState<Set<string>>(new Set());

  const validateField = useCallback((fieldName: string, value: string, rules: Array<(value: string) => string | null>) => {
    const fieldErrors = rules.map(rule => rule(value)).filter(Boolean) as string[];
    
    if (fieldErrors.length > 0) {
      setErrors(prev => ({ ...prev, [fieldName]: fieldErrors[0] }));
      return false;
    } else {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[fieldName];
        return newErrors;
      });
      return true;
    }
  }, []);

  const announceErrors = useCallback((errors: Record<string, string>) => {
    const errorMessages = Object.entries(errors)
      .filter(([field]) => !announcedErrors.has(field))
      .map(([field, message]) => `${field}: ${message}`);
    
    if (errorMessages.length > 0) {
      const announcement = `Form errors: ${errorMessages.join(', ')}`;
      
      const announcementElement = document.createElement('div');
      announcementElement.setAttribute('aria-live', 'assertive');
      announcementElement.setAttribute('aria-atomic', 'true');
      announcementElement.className = 'sr-only';
      announcementElement.textContent = announcement;
      
      document.body.appendChild(announcementElement);
      
      setTimeout(() => {
        document.body.removeChild(announcementElement);
      }, 1000);
      
      setAnnouncedErrors(new Set(Object.keys(errors)));
    }
  }, [announcedErrors]);

  return {
    errors,
    validateField,
    announceErrors,
    clearErrors: () => {
      setErrors({});
      setAnnouncedErrors(new Set());
    }
  };
};

// Hook for keyboard navigation
export const useKeyboardNavigation = (items: Array<{ id: string; element?: HTMLElement }>) => {
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isActive, setIsActive] = useState(false);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!isActive) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setCurrentIndex(prev => (prev + 1) % items.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setCurrentIndex(prev => (prev - 1 + items.length) % items.length);
        break;
      case 'Home':
        e.preventDefault();
        setCurrentIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setCurrentIndex(items.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (currentIndex >= 0 && items[currentIndex]) {
          items[currentIndex].element?.click();
        }
        break;
      case 'Escape':
        setIsActive(false);
        setCurrentIndex(-1);
        break;
    }
  }, [isActive, currentIndex, items]);

  useEffect(() => {
    if (isActive) {
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isActive, handleKeyDown]);

  useEffect(() => {
    if (currentIndex >= 0 && items[currentIndex]?.element) {
      items[currentIndex].element?.focus();
    }
  }, [currentIndex, items]);

  return {
    currentIndex,
    isActive,
    setIsActive,
    setCurrentIndex
  };
};

// Hook for color blindness simulation
export const useColorBlindness = () => {
  const [type, setType] = useState<'none' | 'protanopia' | 'deuteranopia' | 'tritanopia'>('none');

  useEffect(() => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.style.position = 'absolute';
    svg.style.width = '0';
    svg.style.height = '0';
    
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    
    // Protanopia filter (red-blind)
    const protanopia = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    protanopia.setAttribute('id', 'protanopia-filter');
    protanopia.innerHTML = `
      <feColorMatrix type="matrix" values="
        0.567, 0.433, 0, 0, 0
        0.558, 0.442, 0, 0, 0
        0, 0.242, 0.758, 0, 0
        0, 0, 0, 1, 0
      "/>
    `;
    
    // Deuteranopia filter (green-blind)
    const deuteranopia = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    deuteranopia.setAttribute('id', 'deuteranopia-filter');
    deuteranopia.innerHTML = `
      <feColorMatrix type="matrix" values="
        0.625, 0.375, 0, 0, 0
        0.7, 0.3, 0, 0, 0
        0, 0.3, 0.7, 0, 0
        0, 0, 0, 1, 0
      "/>
    `;
    
    // Tritanopia filter (blue-blind)
    const tritanopia = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    tritanopia.setAttribute('id', 'tritanopia-filter');
    tritanopia.innerHTML = `
      <feColorMatrix type="matrix" values="
        0.95, 0.05, 0, 0, 0
        0, 0.433, 0.567, 0, 0
        0, 0.475, 0.525, 0, 0
        0, 0, 0, 1, 0
      "/>
    `;
    
    defs.appendChild(protanopia);
    defs.appendChild(deuteranopia);
    defs.appendChild(tritanopia);
    svg.appendChild(defs);
    
    document.head.appendChild(svg);
    
    return () => {
      document.head.removeChild(svg);
    };
  }, []);

  useEffect(() => {
    document.documentElement.style.filter = {
      protanopia: 'url(#protanopia-filter)',
      deuteranopia: 'url(#deuteranopia-filter)',
      tritanopia: 'url(#tritanopia-filter)',
      none: 'none'
    }[type];
  }, [type]);

  return { type, setType };
};

// Hook for screen reader optimization
export const useScreenReader = () => {
  const [isEnabled, setIsEnabled] = useState(false);

  const announceToScreenReader = useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    const announcement = document.createElement('div');
    announcement.setAttribute('aria-live', priority);
    announcement.setAttribute('aria-atomic', 'true');
    announcement.className = 'sr-only';
    announcement.textContent = message;

    document.body.appendChild(announcement);

    setTimeout(() => {
      document.body.removeChild(announcement);
    }, 1000);
  }, []);

  const markElementForScreenReader = useCallback((element: HTMLElement, label: string) => {
    element.setAttribute('aria-label', label);
    element.setAttribute('role', 'status');
  }, []);

  const createLiveRegion = useCallback((id: string, priority: 'polite' | 'assertive' = 'polite') => {
    const region = document.createElement('div');
    region.id = id;
    region.setAttribute('aria-live', priority);
    region.setAttribute('aria-atomic', 'true');
    region.className = 'sr-only';
    
    document.body.appendChild(region);
    
    return () => {
      document.body.removeChild(region);
    };
  }, []);

  return {
    isEnabled,
    setIsEnabled,
    announceToScreenReader,
    markElementForScreenReader,
    createLiveRegion
  };
};

export default useAccessibility;
