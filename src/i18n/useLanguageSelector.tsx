import { useState, useMemo, useCallback } from 'react';

import { LanguageOption } from '@/core/types';

import { LanguageUtilsService } from './LanguageUtilsService';

export const useLanguageSelector = () => {
  const [currentLanguage, setCurrentLanguage] = useState<LanguageOption>(
    LanguageUtilsService.getCurrentLanguage(),
  );

  // The languages the operator enabled (WALDUR_CORE.LANGUAGE_CHOICES), as
  // the micro-apps' menu offers them too.
  const languageChoices = useMemo<LanguageOption[]>(
    () => LanguageUtilsService.getEnabledChoices(),
    [],
  );

  const setLanguage = useCallback((language: LanguageOption) => {
    setCurrentLanguage(language);
    LanguageUtilsService.setCurrentLanguage(language);
    setTimeout(() => {
      location.reload();
    }, 1000);
  }, []);

  return { currentLanguage, languageChoices, setLanguage };
};
