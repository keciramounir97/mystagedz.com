import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import fr from "../i18n/locales/fr.json";
import en from "../i18n/locales/en.json";
import ar from "../i18n/locales/ar.json";

export type Language = "fr" | "en" | "ar";

type LanguageContextType = {
  language: Language;
  setLanguage: (language: Language) => void;
  cycleLanguage: () => void;
  t: (key: string) => string;
};

const dictionary: Record<Language, Record<string, string>> = { fr, en, ar };
const order: Language[] = ["fr", "en", "ar"];

const LanguageContext = createContext<LanguageContextType | undefined>(
  undefined,
);

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context)
    throw new Error("useLanguage must be used within LanguageProvider");
  return context;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem("language") as Language | null;
    return saved === "fr" || saved === "en" || saved === "ar" ? saved : "fr";
  });

  const setLanguage = (nextLanguage: Language) => {
    setLanguageState(nextLanguage);
    localStorage.setItem("language", nextLanguage);
  };

  const cycleLanguage = () => {
    setLanguage(order[(order.indexOf(language) + 1) % order.length]);
  };

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.body.classList.toggle("rtl", language === "ar");
  }, [language]);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      cycleLanguage,
      t: (key: string) => {
        const value = dictionary[language][key];
        if (value !== undefined) return value;
        return dictionary.fr[key] ?? key;
      },
    }),
    [language],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}
