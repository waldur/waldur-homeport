import { LanguageOption, translate } from 'waldur-i18n-runtime';

import { CountryFlagIcon } from '../CountryFlagIcon';
import { Menu, MenuDisclosure } from '../Menu';

import { LanguageCountry } from './languageCountry';

export type { LanguageOption };

export interface LanguageMenuProps {
  currentLanguage: LanguageOption;
  languageChoices: LanguageOption[];
  onLanguageChange: (language: LanguageOption) => void;
}

/**
 * The user menu's language row, in the portal and in every micro-app: a
 * "Language" row showing the current language in a pill, opening a flyout
 * (a drill-down with Back on a phone) with a row per language. The current
 * language is highlighted and marked `aria-current`. Goes inside a
 * MenuDisclosure.Content.
 */
export function LanguageMenu({
  currentLanguage,
  languageChoices,
  onLanguageChange,
}: LanguageMenuProps) {
  return (
    <MenuDisclosure.Section
      label={
        <span className="relative flex grow items-center">
          {translate('Language')}
          <span className="absolute end-0 top-1/2 flex -translate-y-1/2 items-center justify-center gap-2 rounded-lg bg-tertiary px-3 py-1 text-xs dark:bg-quaternary">
            {currentLanguage.label}
            <CountryFlagIcon
              countryCode={LanguageCountry[currentLanguage.code]}
              size="sm"
            />
          </span>
        </span>
      }
      title={translate('Language')}
      backLabel={translate('Back')}
      contentClassName="w-44 py-3 font-medium"
    >
      {languageChoices.map((language) => {
        const current = language.code === currentLanguage.code;
        return (
          <Menu.Item
            key={language.code}
            className={current ? 'active' : undefined}
            aria-current={current || undefined}
            onSelect={() => onLanguageChange(language)}
          >
            {/* The small flag is scaled, so it keeps its 24px box: 8px more
                makes the 12px gap to the label. */}
            <span className="relative flex shrink-0 items-center me-2">
              <CountryFlagIcon
                countryCode={LanguageCountry[language.code]}
                size="sm"
              />
            </span>
            {language.label}
          </Menu.Item>
        );
      })}
    </MenuDisclosure.Section>
  );
}
