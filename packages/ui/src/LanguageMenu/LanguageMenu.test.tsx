import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MenuDisclosure } from '../Menu';
import { resetViewport, setViewport } from '../testing/viewport';

import { LanguageMenu, LanguageOption } from './LanguageMenu';

const ENGLISH = { code: 'en', label: 'English' };
const ESTONIAN = { code: 'et', label: 'Eesti' };

const renderMenu = (onLanguageChange = vi.fn()) => {
  render(
    <MenuDisclosure defaultOpen>
      <MenuDisclosure.Trigger asChild>
        <button type="button">User menu</button>
      </MenuDisclosure.Trigger>
      <MenuDisclosure.Content>
        <LanguageMenu
          currentLanguage={ENGLISH}
          languageChoices={[ENGLISH, ESTONIAN] as LanguageOption[]}
          onLanguageChange={onLanguageChange}
        />
      </MenuDisclosure.Content>
    </MenuDisclosure>,
  );
  return onLanguageChange;
};

describe('LanguageMenu', () => {
  afterEach(resetViewport);

  it('shows the current language with its flag on the row', () => {
    renderMenu();
    const row = screen.getByRole('button', { name: /Language/ });
    expect(row).toHaveTextContent('English');
    expect(within(row).getByTestId('country-flag')).toHaveClass('flag-us');
  });

  it('lists only the languages it is given, marking the current one', async () => {
    const user = userEvent.setup();
    renderMenu();
    await user.click(screen.getByRole('button', { name: /Language/ }));

    const english = screen.getByRole('button', { name: 'English' });
    const estonian = screen.getByRole('button', { name: 'Eesti' });
    expect(english).toHaveAttribute('aria-current', 'true');
    expect(estonian).not.toHaveAttribute('aria-current');
    expect(within(estonian).getByTestId('country-flag')).toHaveClass('flag-ee');
    expect(
      screen.queryByRole('button', { name: 'Deutsch' }),
    ).not.toBeInTheDocument();
  });

  it('chooses a language from the keyboard', async () => {
    const user = userEvent.setup();
    const onLanguageChange = renderMenu();
    screen.getByRole('button', { name: /Language/ }).focus();
    await user.keyboard('{Enter}');
    await user.tab();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Eesti' })).toHaveFocus();
    await user.keyboard('{Enter}');

    expect(onLanguageChange).toHaveBeenCalledWith(ESTONIAN);
  });

  it('drills down on a phone, and Back returns to the row', async () => {
    setViewport('mobile');
    const user = userEvent.setup();
    renderMenu();
    const row = screen.getByRole('button', { name: /Language/ });
    await user.click(row);

    const back = screen.getByRole('button', { name: /^Back/ });
    expect(back).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Eesti' })).toBeInTheDocument();
    await user.click(back);

    expect(
      screen.queryByRole('button', { name: 'Eesti' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Language/ })).toHaveFocus();
  });
});
