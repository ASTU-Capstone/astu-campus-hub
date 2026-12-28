import translations from './translations.json' with { type: 'json' };

export function translate(text, language) {
  if (language === 'en' || typeof text !== 'string' || !text) return text;
  const entry = translations[text] ?? translations[text[0].toUpperCase() + text.slice(1)];
  return entry?.[language] ?? text;
}
