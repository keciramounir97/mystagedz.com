import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface ThemeColors {
  primary: string;
  secondary: string;
  accent: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  background: string;
  surface: string;
  text: string;
  textSecondary: string;
  border: string;
  shadow: string;
}

export interface ThemeTypography {
  fontFamily: string;
  fontSize: {
    xs: string;
    sm: string;
    base: string;
    lg: string;
    xl: string;
    '2xl': string;
    '3xl': string;
    '4xl': string;
  };
  fontWeight: {
    light: number;
    normal: number;
    medium: number;
    semibold: number;
    bold: number;
  };
  lineHeight: {
    tight: number;
    normal: number;
    relaxed: number;
  };
}

export interface ThemeSpacing {
  xs: string;
  sm: string;
  md: string;
  lg: string;
  xl: string;
  '2xl': string;
  '3xl': string;
  '4xl': string;
}

export interface ThemeBreakpoints {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  '2xl': number;
}

export interface Theme {
  id: string;
  name: string;
  mode: 'light' | 'dark';
  colors: ThemeColors;
  typography: ThemeTypography;
  spacing: ThemeSpacing;
  breakpoints: ThemeBreakpoints;
  borderRadius: {
    sm: string;
    md: string;
    lg: string;
    full: string;
  };
  shadows: {
    sm: string;
    md: string;
    lg: string;
    xl: string;
  };
  transitions: {
    fast: string;
    normal: string;
    slow: string;
  };
}

const defaultLightTheme: Theme = {
  id: 'default-light',
  name: 'Default Light',
  mode: 'light',
  colors: {
    primary: '#33803C',
    secondary: '#1E3C84',
    accent: '#355BA8',
    success: '#22C55E',
    warning: '#F59E0B',
    error: '#EF4444',
    info: '#1E3C84',
    background: '#FFFFFF',
    surface: '#F9FAFB',
    text: '#111827',
    textSecondary: '#6B7280',
    border: '#E5E7EB',
    shadow: 'rgba(0, 0, 0, 0.1)'
  },
  typography: {
    fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
    fontSize: {
      xs: '0.75rem',
      sm: '0.875rem',
      base: '1rem',
      lg: '1.125rem',
      xl: '1.25rem',
      '2xl': '1.5rem',
      '3xl': '1.875rem',
      '4xl': '2.25rem'
    },
    fontWeight: {
      light: 300,
      normal: 400,
      medium: 500,
      semibold: 600,
      bold: 700
    },
    lineHeight: {
      tight: 1.25,
      normal: 1.5,
      relaxed: 1.75
    }
  },
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    '2xl': '3rem',
    '3xl': '4rem',
    '4xl': '6rem'
  },
  breakpoints: {
    xs: 0,
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1280,
    '2xl': 1536
  },
  borderRadius: {
    sm: '0.25rem',
    md: '0.375rem',
    lg: '0.5rem',
    full: '9999px'
  },
  shadows: {
    sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
    md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
    lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
    xl: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
  },
  transitions: {
    fast: '150ms ease-in-out',
    normal: '300ms ease-in-out',
    slow: '500ms ease-in-out'
  }
};

const defaultDarkTheme: Theme = {
  ...defaultLightTheme,
  id: 'default-dark',
  name: 'Default Dark',
  mode: 'dark',
  colors: {
    primary: '#459C4F',
    secondary: '#355BA8',
    accent: '#1E3C84',
    success: '#4ADE80',
    warning: '#FCD34D',
    error: '#F87171',
    info: '#355BA8',
    background: '#111827',
    surface: '#1F2937',
    text: '#F9FAFB',
    textSecondary: '#D1D5DB',
    border: '#374151',
    shadow: 'rgba(0, 0, 0, 0.3)'
  }
};

const predefinedThemes: Theme[] = [
  defaultLightTheme,
  defaultDarkTheme,
  {
    ...defaultLightTheme,
    id: 'blue-ocean',
    name: 'Blue Ocean',
    colors: {
      primary: '#0EA5E9',
      secondary: '#64748B',
      accent: '#06B6D4',
      success: '#10B981',
      warning: '#F59E0B',
      error: '#EF4444',
      info: '#0EA5E9',
      background: '#F0F9FF',
      surface: '#E0F2FE',
      text: '#0C4A6E',
      textSecondary: '#64748B',
      border: '#BAE6FD',
      shadow: 'rgba(14, 165, 233, 0.1)'
    }
  },
  {
    ...defaultLightTheme,
    id: 'forest-green',
    name: 'Forest Green',
    colors: {
      primary: '#059669',
      secondary: '#6B7280',
      accent: '#10B981',
      success: '#22C55E',
      warning: '#F59E0B',
      error: '#EF4444',
      info: '#059669',
      background: '#F0FDF4',
      surface: '#DCFCE7',
      text: '#064E3B',
      textSecondary: '#6B7280',
      border: '#BBF7D0',
      shadow: 'rgba(5, 150, 105, 0.1)'
    }
  },
  {
    ...defaultLightTheme,
    id: 'sunset-orange',
    name: 'Sunset Orange',
    colors: {
      primary: '#EA580C',
      secondary: '#6B7280',
      accent: '#F97316',
      success: '#22C55E',
      warning: '#F59E0B',
      error: '#EF4444',
      info: '#EA580C',
      background: '#FFF7ED',
      surface: '#FED7AA',
      text: '#7C2D12',
      textSecondary: '#6B7280',
      border: '#FED7AA',
      shadow: 'rgba(234, 88, 12, 0.1)'
    }
  }
];

interface ThemeContextType {
  theme: Theme;
  themes: Theme[];
  setTheme: (themeId: string) => void;
  toggleMode: () => void;
  isDarkMode: boolean;
  customizeTheme: (customizations: Partial<Theme>) => void;
  resetTheme: () => void;
  exportTheme: () => string;
  importTheme: (themeData: string) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(defaultLightTheme);
  const [themes, setThemes] = useState<Theme[]>(predefinedThemes);

  // Load saved theme from localStorage
  useEffect(() => {
    const savedThemeId = localStorage.getItem('selected-theme');
    if (savedThemeId) {
      const savedTheme = themes.find(t => t.id === savedThemeId);
      if (savedTheme) {
        setThemeState(savedTheme);
      }
    }

    // Load custom themes
    const customThemesData = localStorage.getItem('custom-themes');
    if (customThemesData) {
      try {
        const customThemes = JSON.parse(customThemesData);
        setThemes([...predefinedThemes, ...customThemes]);
      } catch (error) {
        console.error('Failed to load custom themes:', error);
      }
    }
  }, []);

  // Apply theme to document
  useEffect(() => {
    const root = document.documentElement;
    
    // Apply CSS variables
    Object.entries(theme.colors).forEach(([key, value]) => {
      root.style.setProperty(`--color-${key}`, value);
    });
    
    Object.entries(theme.typography.fontSize).forEach(([key, value]) => {
      root.style.setProperty(`--font-size-${key}`, value);
    });
    
    Object.entries(theme.spacing).forEach(([key, value]) => {
      root.style.setProperty(`--spacing-${key}`, value);
    });
    
    // Apply theme mode
    root.setAttribute('data-theme', theme.mode);
    
    // Save to localStorage
    localStorage.setItem('selected-theme', theme.id);
  }, [theme]);

  const setTheme = useCallback((themeId: string) => {
    const selectedTheme = themes.find(t => t.id === themeId);
    if (selectedTheme) {
      setThemeState(selectedTheme);
    }
  }, [themes]);

  const toggleMode = useCallback(() => {
    const currentMode = theme.mode;
    const oppositeMode = currentMode === 'light' ? 'dark' : 'light';
    
    // Find theme with same colors but opposite mode
    const oppositeTheme = themes.find(t => 
      t.mode === oppositeMode && 
      t.id === theme.id.replace(currentMode, oppositeMode)
    );
    
    if (oppositeTheme) {
      setThemeState(oppositeTheme);
    } else {
      // Create opposite mode theme
      const newTheme: Theme = {
        ...theme,
        id: `custom-${oppositeMode}-${Date.now()}`,
        name: `${theme.name} (${oppositeMode})`,
        mode: oppositeMode,
        colors: oppositeMode === 'dark' ? {
          ...theme.colors,
          background: '#111827',
          surface: '#1F2937',
          text: '#F9FAFB',
          textSecondary: '#D1D5DB',
          border: '#374151',
          shadow: 'rgba(0, 0, 0, 0.3)'
        } : {
          ...theme.colors,
          background: '#FFFFFF',
          surface: '#F9FAFB',
          text: '#111827',
          textSecondary: '#6B7280',
          border: '#E5E7EB',
          shadow: 'rgba(0, 0, 0, 0.1)'
        }
      };
      
      setThemes(prev => [...prev, newTheme]);
      setThemeState(newTheme);
    }
  }, [theme, themes]);

  const customizeTheme = useCallback((customizations: Partial<Theme>) => {
    const customTheme: Theme = {
      ...theme,
      ...customizations,
      id: `custom-${Date.now()}`,
      name: customizations.name || `Custom ${theme.name}`
    };
    
    setThemes(prev => [...prev, customTheme]);
    setThemeState(customTheme);
  }, [theme]);

  const resetTheme = useCallback(() => {
    setThemeState(defaultLightTheme);
    localStorage.removeItem('selected-theme');
  }, []);

  const exportTheme = useCallback(() => {
    return JSON.stringify(theme, null, 2);
  }, [theme]);

  const importTheme = useCallback((themeData: string) => {
    try {
      const importedTheme = JSON.parse(themeData);
      
      // Validate theme structure
      if (!importedTheme.id || !importedTheme.name || !importedTheme.colors) {
        throw new Error('Invalid theme structure');
      }
      
      const newTheme: Theme = {
        ...defaultLightTheme,
        ...importedTheme
      };
      
      setThemes(prev => [...prev, newTheme]);
      setThemeState(newTheme);
    } catch (error) {
      console.error('Failed to import theme:', error);
      throw error;
    }
  }, []);

  const value: ThemeContextType = {
    theme,
    themes,
    setTheme,
    toggleMode,
    isDarkMode: theme.mode === 'dark',
    customizeTheme,
    resetTheme,
    exportTheme,
    importTheme
  };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextType {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

// Hook for responsive design
export function useBreakpoint() {
  const { theme } = useTheme();
  const [breakpoint, setBreakpoint] = useState<keyof Theme['breakpoints']>('xs');

  useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth;
      
      if (width >= theme.breakpoints['2xl']) {
        setBreakpoint('2xl');
      } else if (width >= theme.breakpoints.xl) {
        setBreakpoint('xl');
      } else if (width >= theme.breakpoints.lg) {
        setBreakpoint('lg');
      } else if (width >= theme.breakpoints.md) {
        setBreakpoint('md');
      } else if (width >= theme.breakpoints.sm) {
        setBreakpoint('sm');
      } else {
        setBreakpoint('xs');
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [theme.breakpoints]);

  return breakpoint;
}

// Hook for media queries
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(query);
    
    if (media.matches !== matches) {
      setMatches(media.matches);
    }
    
    const listener = () => setMatches(media.matches);
    media.addEventListener('change', listener);
    
    return () => media.removeEventListener('change', listener);
  }, [matches, query]);

  return matches;
}

// Utility functions for theme usage
export function getColor(colorName: keyof Theme['colors'], alpha?: number): string {
  const { theme } = useTheme();
  const color = theme.colors[colorName];
  
  if (alpha !== undefined) {
    // Convert hex to rgba
    const hex = color.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  
  return color;
}

export function getSpacing(spacingName: keyof Theme['spacing']): string {
  const { theme } = useTheme();
  return theme.spacing[spacingName];
}

export function getFontSize(sizeName: keyof Theme['typography']['fontSize']): string {
  const { theme } = useTheme();
  return theme.typography.fontSize[sizeName];
}

export function getShadow(shadowName: keyof Theme['shadows']): string {
  const { theme } = useTheme();
  return theme.shadows[shadowName];
}

export function getTransition(speedName: keyof Theme['transitions']): string {
  const { theme } = useTheme();
  return theme.transitions[speedName];
}

export default ThemeProvider;
