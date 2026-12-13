import { useState, useCallback } from 'react';

import {
  LanguageOption,
  useLanguageSelector as useSharedLanguageSelector,
} from 'waldur-i18n-runtime';

/**
 * The shared language selector, reloading the page after a switch so every
 * translated string picks up the new dictionary. The choice shows at once,
 * before the reload.
 */
export const useLanguageSelector = () => {
  const shared = useSharedLanguageSelector();
  const [chosen, setChosen] = useState<LanguageOption>();
  const selectLanguage = shared.setLanguage;

  const setLanguage = useCallback(
    (language: LanguageOption) => {
      setChosen(language);
      selectLanguage(language);
      setTimeout(() => {
        location.reload();
      }, 1000);
    },
    [selectLanguage],
  );

  return {
    currentLanguage: chosen ?? shared.currentLanguage,
    languageChoices: shared.languageChoices,
    setLanguage,
  };
};
