import React, { createContext, useContext, useEffect, useState } from 'react';
import translations from './translations.json';

const LanguageContext = createContext(null);
const storageKey = 'astu.language';
export const languages = { en: 'English', om: 'Afaan Oromoo', am: 'አማርኛ' };

function initialLanguage() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (Object.hasOwn(languages, saved)) return saved;
  } catch {
    // Storage may be disabled.
  }
  return 'en';
}

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(initialLanguage);
  const t = (text) => {
    if (language === 'en' || typeof text !== 'string' || !text) return text;
    const entry = translations[text] ?? translations[text[0].toUpperCase() + text.slice(1)];
    return entry?.[language] ?? text;
  };

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = 'ASTU Pulse — ' + t('Digital Campus Notice & Event Aggregator');
    try {
      localStorage.setItem(storageKey, language);
    } catch {
      // Keep the in-memory selection available for this visit.
    }
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);
