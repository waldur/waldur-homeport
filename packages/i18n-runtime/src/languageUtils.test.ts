import { describe, expect, it, vi } from 'vitest';

import { LanguageUtilsService, parseLanguageCodes } from './languageUtils';

const en = { code: 'en', label: 'English' };
const et = { code: 'et', label: 'Eesti' };
const languageChoices = [en, et];

const makeStorage = (initial: string | null = null) => {
  let value = initial;
  return {
    get: () => value,
    set: (v: string) => {
      value = v;
    },
  };
};

// vitest-location-mock resets window.location to a fresh mock before every
// test (see test/setupTests.js), so no manual save/restore is needed here.
const setUrlLanguage = (code: string | null) => {
  window.location.assign(code ? `?language=${code}` : '?');
};

describe('LanguageUtilsService.getChoices', () => {
  it('returns an empty array before init() has ever been called', () => {
    // A consumer that never reaches a live backend (e.g. a standalone
    // micro-app with no session) may call getChoices() with no prior
    // init() at all — this must not throw.
    expect(LanguageUtilsService.getChoices()).toEqual([]);
  });
});

describe('LanguageUtilsService.checkLanguage', () => {
  it('prefers the URL param over stored/default language', () => {
    setUrlLanguage('et');
    const loadLocale = vi.fn().mockResolvedValue({ default: {} });
    LanguageUtilsService.init({
      languageChoices,
      defaultLanguage: 'en',
      loadLocale,
      storage: makeStorage('en'),
    });
    LanguageUtilsService.checkLanguage();
    expect(LanguageUtilsService.getCurrentLanguage()).toEqual(et);
  });

  it('falls back to stored language when no URL param is set', () => {
    setUrlLanguage(null);
    const loadLocale = vi.fn().mockResolvedValue({ default: {} });
    LanguageUtilsService.init({
      languageChoices,
      defaultLanguage: 'en',
      loadLocale,
      storage: makeStorage('et'),
    });
    LanguageUtilsService.checkLanguage();
    expect(LanguageUtilsService.getCurrentLanguage()).toEqual(et);
  });

  it('falls back to the configured default language, then the first choice', () => {
    setUrlLanguage(null);
    const loadLocale = vi.fn().mockResolvedValue({ default: {} });
    LanguageUtilsService.init({
      languageChoices,
      defaultLanguage: 'et',
      loadLocale,
      storage: makeStorage(null),
    });
    LanguageUtilsService.checkLanguage();
    expect(LanguageUtilsService.getCurrentLanguage()).toEqual(et);

    LanguageUtilsService.init({
      languageChoices,
      defaultLanguage: 'not-a-real-code',
      loadLocale,
      storage: makeStorage(null),
    });
    LanguageUtilsService.checkLanguage();
    expect(LanguageUtilsService.getCurrentLanguage()).toEqual(en);
  });

  it('persists the resolved language and loads its locale data', async () => {
    setUrlLanguage(null);
    const storage = makeStorage(null);
    const loadLocale = vi.fn().mockResolvedValue({ default: { hi: 'tere' } });
    LanguageUtilsService.init({
      languageChoices,
      defaultLanguage: 'et',
      loadLocale,
      storage,
    });
    LanguageUtilsService.checkLanguage();
    expect(storage.get()).toBe('et');
    expect(loadLocale).toHaveBeenCalledWith('et');
    await vi.waitFor(() =>
      expect(LanguageUtilsService.dictionary).toEqual({ hi: 'tere' }),
    );
  });

  it('settles whenLoaded() once the dictionary has loaded', async () => {
    setUrlLanguage(null);
    const loadLocale = vi
      .fn()
      .mockResolvedValue({ default: { Reload: 'Laadi uuesti' } });
    LanguageUtilsService.init({
      languageChoices,
      defaultLanguage: 'et',
      loadLocale,
      storage: makeStorage(null),
    });
    LanguageUtilsService.checkLanguage();
    await LanguageUtilsService.whenLoaded();
    expect(LanguageUtilsService.dictionary).toEqual({ Reload: 'Laadi uuesti' });
  });

  it('settles whenLoaded() even if the locale fails to load', async () => {
    setUrlLanguage(null);
    LanguageUtilsService.init({
      languageChoices,
      defaultLanguage: 'et',
      loadLocale: vi.fn().mockRejectedValue(new Error('offline')),
      storage: makeStorage(null),
    });
    LanguageUtilsService.checkLanguage();
    await expect(LanguageUtilsService.whenLoaded()).resolves.toBeUndefined();
  });
});

describe('parseLanguageCodes', () => {
  it.each([
    ['en,et,de', ['en', 'et', 'de']],
    [' en , et ', ['en', 'et']],
    [
      ['en', 'et'],
      ['en', 'et'],
    ],
    ['', []],
    [undefined, []],
  ])('reads %j as %j', (setting, codes) => {
    expect(parseLanguageCodes(setting)).toEqual(codes);
  });
});

describe('LanguageUtilsService.getEnabledChoices', () => {
  const de = { code: 'de', label: 'Deutsch' };
  const init = (enabledLanguages?: string[]) =>
    LanguageUtilsService.init({
      languageChoices: [et, en, de],
      loadLocale: vi.fn().mockResolvedValue({ default: {} }),
      storage: makeStorage(),
      enabledLanguages,
    });

  it('offers only the enabled languages, by code', () => {
    init(['en', 'et']);
    expect(LanguageUtilsService.getEnabledChoices()).toEqual([en, et]);
  });

  it('matches exact codes, not parts of the setting', () => {
    // "e" is part of "en,et"; a substring test would offer it.
    const e = { code: 'e', label: 'E' };
    LanguageUtilsService.init({
      languageChoices: [en, e],
      loadLocale: vi.fn().mockResolvedValue({ default: {} }),
      storage: makeStorage(),
      enabledLanguages: parseLanguageCodes('en,et'),
    });
    expect(LanguageUtilsService.getEnabledChoices()).toEqual([en]);
  });

  it('offers every language without a setting, or when none of it is known', () => {
    init(undefined);
    expect(LanguageUtilsService.getEnabledChoices()).toEqual([de, en, et]);
    init(['xx']);
    expect(LanguageUtilsService.getEnabledChoices()).toEqual([de, en, et]);
  });
});
