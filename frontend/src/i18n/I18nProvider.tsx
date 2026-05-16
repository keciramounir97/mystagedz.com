import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface TranslationNamespace {
  [key: string]: string | TranslationNamespace;
}

export interface Locale {
  code: string;
  name: string;
  nativeName: string;
  rtl: boolean;
  dateFormat: string;
  timeFormat: string;
  currency: string;
  numberFormat: {
    decimal: string;
    thousands: string;
  };
  translations: TranslationNamespace;
}

export interface I18nConfig {
  defaultLocale: string;
  fallbackLocale: string;
  supportedLocales: string[];
  debug?: boolean;
}

const defaultLocales: Locale[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    rtl: false,
    dateFormat: 'MM/DD/YYYY',
    timeFormat: 'h:mm A',
    currency: 'USD',
    numberFormat: {
      decimal: '.',
      thousands: ','
    },
    translations: {
      common: {
        yes: 'Yes',
        no: 'No',
        ok: 'OK',
        cancel: 'Cancel',
        save: 'Save',
        delete: 'Delete',
        edit: 'Edit',
        add: 'Add',
        search: 'Search',
        loading: 'Loading...',
        error: 'Error',
        success: 'Success',
        warning: 'Warning',
        info: 'Info'
      },
      auth: {
        login: 'Login',
        logout: 'Logout',
        register: 'Register',
        email: 'Email',
        password: 'Password',
        confirmPassword: 'Confirm Password',
        forgotPassword: 'Forgot Password?',
        rememberMe: 'Remember Me',
        loginSuccess: 'Login successful',
        loginError: 'Login failed',
        registerSuccess: 'Registration successful',
        registerError: 'Registration failed'
      },
      navigation: {
        home: 'Home',
        dashboard: 'Dashboard',
        profile: 'Profile',
        settings: 'Settings',
        users: 'Users',
        reports: 'Reports',
        help: 'Help',
        about: 'About'
      },
      validation: {
        required: 'This field is required',
        email: 'Please enter a valid email',
        minLength: 'Minimum {{count}} characters required',
        maxLength: 'Maximum {{count}} characters allowed',
        passwordMatch: 'Passwords do not match',
        invalidFormat: 'Invalid format'
      }
    }
  },
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    rtl: false,
    dateFormat: 'DD/MM/YYYY',
    timeFormat: 'HH:mm',
    currency: 'EUR',
    numberFormat: {
      decimal: ',',
      thousands: ' '
    },
    translations: {
      common: {
        yes: 'Oui',
        no: 'Non',
        ok: 'OK',
        cancel: 'Annuler',
        save: 'Enregistrer',
        delete: 'Supprimer',
        edit: 'Modifier',
        add: 'Ajouter',
        search: 'Rechercher',
        loading: 'Chargement...',
        error: 'Erreur',
        success: 'Succès',
        warning: 'Avertissement',
        info: 'Information'
      },
      auth: {
        login: 'Connexion',
        logout: 'Déconnexion',
        register: 'S\'inscrire',
        email: 'Email',
        password: 'Mot de passe',
        confirmPassword: 'Confirmer le mot de passe',
        forgotPassword: 'Mot de passe oublié?',
        rememberMe: 'Se souvenir de moi',
        loginSuccess: 'Connexion réussie',
        loginError: 'Échec de la connexion',
        registerSuccess: 'Inscription réussie',
        registerError: 'Échec de l\'inscription'
      },
      navigation: {
        home: 'Accueil',
        dashboard: 'Tableau de bord',
        profile: 'Profil',
        settings: 'Paramètres',
        users: 'Utilisateurs',
        reports: 'Rapports',
        help: 'Aide',
        about: 'À propos'
      },
      validation: {
        required: 'Ce champ est obligatoire',
        email: 'Veuillez entrer un email valide',
        minLength: 'Minimum {{count}} caractères requis',
        maxLength: 'Maximum {{count}} caractères autorisés',
        passwordMatch: 'Les mots de passe ne correspondent pas',
        invalidFormat: 'Format invalide'
      }
    }
  },
  {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    rtl: true,
    dateFormat: 'DD/MM/YYYY',
    timeFormat: 'HH:mm',
    currency: 'SAR',
    numberFormat: {
      decimal: '.',
      thousands: ','
    },
    translations: {
      common: {
        yes: 'نعم',
        no: 'لا',
        ok: 'موافق',
        cancel: 'إلغاء',
        save: 'حفظ',
        delete: 'حذف',
        edit: 'تعديل',
        add: 'إضافة',
        search: 'بحث',
        loading: 'جاري التحميل...',
        error: 'خطأ',
        success: 'نجح',
        warning: 'تحذير',
        info: 'معلومات'
      },
      auth: {
        login: 'تسجيل الدخول',
        logout: 'تسجيل الخروج',
        register: 'تسجيل',
        email: 'البريد الإلكتروني',
        password: 'كلمة المرور',
        confirmPassword: 'تأكيد كلمة المرور',
        forgotPassword: 'نسيت كلمة المرور؟',
        rememberMe: 'تذكرني',
        loginSuccess: 'تم تسجيل الدخول بنجاح',
        loginError: 'فشل تسجيل الدخول',
        registerSuccess: 'تم التسجيل بنجاح',
        registerError: 'فشل التسجيل'
      },
      navigation: {
        home: 'الرئيسية',
        dashboard: 'لوحة التحكم',
        profile: 'الملف الشخصي',
        settings: 'الإعدادات',
        users: 'المستخدمون',
        reports: 'التقارير',
        help: 'مساعدة',
        about: 'حول'
      },
      validation: {
        required: 'هذا الحقل مطلوب',
        email: 'يرجى إدخال بريد إلكتروني صحيح',
        minLength: 'الحد الأدنى {{count}} حرف',
        maxLength: 'الحد الأقصى {{count}} حرف',
        passwordMatch: 'كلمات المرور غير متطابقة',
        invalidFormat: 'تنسيق غير صحيح'
      }
    }
  }
];

interface I18nContextType {
  locale: string;
  setLocale: (locale: string) => void;
  t: (key: string, params?: Record<string, any>) => string;
  formatDate: (date: Date) => string;
  formatTime: (date: Date) => string;
  formatDateTime: (date: Date) => string;
  formatNumber: (number: number) => string;
  formatCurrency: (amount: number) => string;
  isRTL: boolean;
  supportedLocales: Locale[];
  currentLocale: Locale;
  addTranslations: (locale: string, namespace: string, translations: TranslationNamespace) => void;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

export function I18nProvider({ 
  children, 
  config = { defaultLocale: 'en', fallbackLocale: 'en', supportedLocales: ['en'] }
}: { 
  children: React.ReactNode;
  config?: I18nConfig;
}) {
  const [locale, setLocaleState] = useState(config.defaultLocale);
  const [translations, setTranslations] = useState<Map<string, TranslationNamespace>>(new Map());

  // Initialize translations
  useEffect(() => {
    const translationMap = new Map<string, TranslationNamespace>();
    
    defaultLocales.forEach(localeData => {
      if (config.supportedLocales.includes(localeData.code)) {
        translationMap.set(localeData.code, localeData.translations);
      }
    });
    
    setTranslations(translationMap);

    // Load saved locale from localStorage
    const savedLocale = localStorage.getItem('locale');
    if (savedLocale && config.supportedLocales.includes(savedLocale)) {
      setLocaleState(savedLocale);
    }
  }, [config.supportedLocales]);

  // Update document direction and language
  useEffect(() => {
    const currentLocaleData = getCurrentLocale();
    document.documentElement.lang = locale;
    document.documentElement.dir = currentLocaleData.rtl ? 'rtl' : 'ltr';
    
    // Save to localStorage
    localStorage.setItem('locale', locale);
  }, [locale]);

  const getCurrentLocale = useCallback((): Locale => {
    return defaultLocales.find(l => l.code === locale) || defaultLocales[0];
  }, [locale]);

  const setLocale = useCallback((newLocale: string) => {
    if (config.supportedLocales.includes(newLocale)) {
      setLocaleState(newLocale);
    } else {
      console.warn(`Locale "${newLocale}" is not supported`);
    }
  }, [config.supportedLocales]);

  const t = useCallback((key: string, params?: Record<string, any>): string => {
    const currentTranslations = translations.get(locale);
    const fallbackTranslations = translations.get(config.fallbackLocale);
    
    // Try to get translation from current locale
    let translation = getNestedTranslation(currentTranslations, key);
    
    // Fallback to fallback locale
    if (!translation && fallbackTranslations) {
      translation = getNestedTranslation(fallbackTranslations, key);
    }
    
    // If still not found, return the key
    if (!translation) {
      if (config.debug) {
        console.warn(`Translation not found for key: "${key}"`);
      }
      return key;
    }
    
    // Replace parameters
    if (params) {
      return replaceParams(translation, params);
    }
    
    return translation;
  }, [locale, translations, config.fallbackLocale, config.debug]);

  const formatDate = useCallback((date: Date): string => {
    const currentLocaleData = getCurrentLocale();
    return formatDateString(date, currentLocaleData.dateFormat);
  }, [getCurrentLocale]);

  const formatTime = useCallback((date: Date): string => {
    const currentLocaleData = getCurrentLocale();
    return formatTimeString(date, currentLocaleData.timeFormat);
  }, [getCurrentLocale]);

  const formatDateTime = useCallback((date: Date): string => {
    return `${formatDate(date)} ${formatTime(date)}`;
  }, [formatDate, formatTime]);

  const formatNumber = useCallback((number: number): string => {
    const currentLocaleData = getCurrentLocale();
    return formatNumberString(number, currentLocaleData.numberFormat);
  }, [getCurrentLocale]);

  const formatCurrency = useCallback((amount: number): string => {
    const currentLocaleData = getCurrentLocale();
    const formattedNumber = formatNumberString(amount, currentLocaleData.numberFormat);
    return `${currentLocaleData.currency} ${formattedNumber}`;
  }, [getCurrentLocale]);

  const addTranslations = useCallback((localeCode: string, namespace: string, newTranslations: TranslationNamespace) => {
    const existingTranslations = translations.get(localeCode) || {};
    const updatedTranslations = {
      ...existingTranslations,
      [namespace]: newTranslations
    };
    
    setTranslations(prev => new Map(prev.set(localeCode, updatedTranslations)));
  }, [translations]);

  const value: I18nContextType = {
    locale,
    setLocale,
    t,
    formatDate,
    formatTime,
    formatDateTime,
    formatNumber,
    formatCurrency,
    isRTL: getCurrentLocale().rtl,
    supportedLocales: defaultLocales.filter(l => config.supportedLocales.includes(l.code)),
    currentLocale: getCurrentLocale(),
    addTranslations
  };

  return (
    <I18nContext.Provider value={value}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextType {
  const context = useContext(I18nContext);
  if (context === undefined) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return context;
}

// Helper functions
function getNestedTranslation(translations: TranslationNamespace | undefined, key: string): string | undefined {
  if (!translations) return undefined;
  
  const keys = key.split('.');
  let current: any = translations;
  
  for (const k of keys) {
    if (current && typeof current === 'object' && k in current) {
      current = current[k];
    } else {
      return undefined;
    }
  }
  
  return typeof current === 'string' ? current : undefined;
}

function replaceParams(translation: string, params: Record<string, any>): string {
  return translation.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return params[key] !== undefined ? String(params[key]) : match;
  });
}

function formatDateString(date: Date, format: string): string {
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const year = date.getFullYear();
  
  return format
    .replace('DD', day)
    .replace('MM', month)
    .replace('YYYY', year.toString());
}

function formatTimeString(date: Date, format: string): string {
  let hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  
  if (format.includes('h')) {
    hours = hours % 12 || 12;
  }
  
  const formattedHours = hours.toString().padStart(2, '0');
  
  return format
    .replace('h', formattedHours)
    .replace('H', formattedHours)
    .replace('mm', minutes)
    .replace('A', ampm);
}

function formatNumberString(number: number, format: { decimal: string; thousands: string }): string {
  const parts = number.toString().split('.');
  const integerPart = parts[0];
  const decimalPart = parts[1] || '';
  
  // Add thousands separator
  const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, format.thousands);
  
  // Combine with decimal part
  if (decimalPart) {
    return `${formattedInteger}${format.decimal}${decimalPart}`;
  }
  
  return formattedInteger;
}

// Hook for pluralization
export function usePluralization() {
  const { locale } = useI18n();
  
  const pluralize = useCallback((count: number, singular: string, plural?: string): string => {
    const pluralForm = plural || singular + 's';
    
    switch (locale) {
      case 'ar':
        // Arabic has complex pluralization rules
        if (count === 0) return `${count} ${singular}`;
        if (count === 1) return `${count} ${singular}`;
        if (count === 2) return `${count} ${pluralForm}`;
        if (count % 100 >= 3 && count % 100 <= 10) return `${count} ${pluralForm}`;
        return `${count} ${pluralForm}`;
      
      case 'fr':
        // French: singular for 0 and 1, plural for everything else
        return count <= 1 ? `${count} ${singular}` : `${count} ${pluralForm}`;
      
      default:
        // English and others: singular for 1, plural for everything else
        return count === 1 ? `${count} ${singular}` : `${count} ${pluralForm}`;
    }
  }, [locale]);
  
  return { pluralize };
}

// Hook for lazy loading translations
export function useLazyTranslations() {
  const { addTranslations } = useI18n();
  
  const loadTranslations = useCallback(async (locale: string, namespace: string, url: string) => {
    try {
      const response = await fetch(url);
      const translations = await response.json();
      addTranslations(locale, namespace, translations);
    } catch (error) {
      console.error(`Failed to load translations for ${locale}:${namespace}`, error);
    }
  }, [addTranslations]);
  
  return { loadTranslations };
}

// Component for language switcher
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, supportedLocales, currentLocale } = useI18n();
  
  return (
    <div className={className}>
      <select
        value={locale}
        onChange={(e) => setLocale(e.target.value)}
        className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
      >
        {supportedLocales.map((loc) => (
          <option key={loc.code} value={loc.code}>
            {loc.nativeName} ({loc.name})
          </option>
        ))}
      </select>
    </div>
  );
}

// Higher-order component for translating component names
export function withTranslation<P extends object>(
  Component: React.ComponentType<P>,
  translationNamespace: string
) {
  return function TranslatedComponent(props: P) {
    const { t } = useI18n();
    
    const translate = useCallback((key: string, params?: Record<string, any>) => {
      return t(`${translationNamespace}.${key}`, params);
    }, [t]);
    
    return <Component {...props} t={translate} />;
  };
}

export default I18nProvider;
