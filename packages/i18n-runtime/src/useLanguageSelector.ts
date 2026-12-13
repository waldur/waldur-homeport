import { useCallback } from 'react';

import { LanguageUtilsService } from './languageUtils';
import { LanguageOption } from './types';

/**
 * The current language, the languages the operator enabled
 * (LanguageUtilsConfig.enabledLanguages), and a setter. No reload after
 * switching: LanguageUtilsService.dictionary is a plain mutable property,
 * not React state, so nothing re-renders already-translated text when a new
 * dictionary loads, and the host decides how to handle that (the portal's
 * src/i18n/useLanguageSelector.tsx and waldur-shell both reload).
 *
 * Both values read the singleton on every render instead of copying it into
 * useState: a host that renders before init()/checkLanguage() run would
 * otherwise keep the empty first value.
 */
export function useLanguageSelector() {
  const currentLanguage = LanguageUtilsService.getCurrentLanguage();
  const languageChoices = LanguageUtilsService.getEnabledChoices();

  const setLanguage = useCallback((language: LanguageOption) => {
    LanguageUtilsService.setCurrentLanguage(language);
  }, []);

  return { currentLanguage, languageChoices, setLanguage };
}
