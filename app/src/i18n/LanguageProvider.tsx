import { useLocales } from 'expo-localization';
import React, { createContext, ReactNode, useContext, useMemo } from 'react';
import { Language, LanguagePreference } from '../models/types';
import { useLanguageViewModel } from '../viewmodels/useLanguageViewModel';
import { Messages, MESSAGES } from './messages';

interface I18n {
  t: Messages;
  /** The language on screen, after resolving `system`. */
  language: Language;
  preference: LanguagePreference;
  setPreference: (preference: LanguagePreference) => void;
}

const I18nContext = createContext<I18n | null>(null);

/** Must sit inside ServicesProvider. */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const { preference, setPreference } = useLanguageViewModel();
  // Only the phone's first preferred language counts.
  const system: Language = useLocales()[0]?.languageCode === 'sv' ? 'sv' : 'en';
  const language = preference === 'system' ? system : preference;
  const value = useMemo(
    () => ({ t: MESSAGES[language], language, preference, setPreference }),
    [language, preference, setPreference],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const i18n = useContext(I18nContext);
  if (!i18n) throw new Error('useI18n must be used inside <LanguageProvider>');
  return i18n;
}
