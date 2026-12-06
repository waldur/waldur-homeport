import {
  LanguageUtilsService,
  getDateLocale,
  getUserLocale,
  loadSharedLocale,
  numberFormatter,
  parseLanguageCodes,
} from 'waldur-i18n-runtime';

import { ENV } from '@/core/config';
import { LanguageStorage } from '@/core/StorageManager';

export { LanguageUtilsService, getDateLocale, getUserLocale, numberFormatter };

/** Wires the shared i18n runtime to this app's ENV/storage. Call once before checkLanguage(). */
export function initLanguageUtils() {
  LanguageUtilsService.init({
    languageChoices: ENV.languageChoices,
    defaultLanguage: ENV.defaultLanguage,
    loadLocale: loadSharedLocale,
    storage: LanguageStorage,
    enabledLanguages: parseLanguageCodes(
      ENV.plugins?.WALDUR_CORE?.LANGUAGE_CHOICES,
    ),
  });
}
