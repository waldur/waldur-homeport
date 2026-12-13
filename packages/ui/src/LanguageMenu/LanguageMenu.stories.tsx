import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { BaseButton } from '../Button';
import { MenuDisclosure } from '../Menu';

import { LanguageMenu, LanguageOption } from './LanguageMenu';

const LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English' },
  { code: 'et', label: 'Eesti' },
  { code: 'de', label: 'Deutsch' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
];

const meta: Meta<typeof LanguageMenu> = {
  title: 'Navigation/LanguageMenu',
  component: LanguageMenu,
  parameters: {
    docs: {
      description: {
        component:
          "The user menu's language row, in the portal and the micro-apps: a flyout (a drill-down with Back on a phone) listing the enabled languages with their flags, the current one highlighted and marked aria-current.",
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof LanguageMenu>;

export const Default: Story = {
  render: () => {
    const [current, setCurrent] = useState<LanguageOption>(LANGUAGES[0]);
    return (
      <div className="p-10">
        <MenuDisclosure>
          <MenuDisclosure.Trigger asChild>
            <BaseButton variant="secondary" label="Preferences" />
          </MenuDisclosure.Trigger>
          <MenuDisclosure.Content className="w-[275px] py-3 text-sm font-medium">
            <LanguageMenu
              currentLanguage={current}
              languageChoices={LANGUAGES}
              onLanguageChange={setCurrent}
            />
          </MenuDisclosure.Content>
        </MenuDisclosure>
      </div>
    );
  },
};
