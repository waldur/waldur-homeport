import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ExternalLink } from 'waldur-js-client';

import { AppShortcut, QuickShortcutsMenu } from './QuickShortcutsMenu';

const apps: AppShortcut[] = [
  {
    key: 'provider-calls',
    title: 'Calls for providers',
    description: 'Requests and assessments in calls',
    href: '/provider-calls/',
    icon: 'megaphone',
  },
  {
    key: 'unknown-icon',
    title: 'Some tool',
    description: '',
    href: '/some-tool/',
    icon: 'no-such-icon',
  },
];

const links = [
  {
    uuid: 'l1',
    name: 'Status page',
    description: 'Service status',
    link: 'https://status.example.org/',
    image: null,
  },
] as unknown as ExternalLink[];

const renderMenu = (props: { apps?: typeof apps; links?: ExternalLink[] }) =>
  render(
    <QuickShortcutsMenu apps={props.apps ?? []} links={props.links ?? []}>
      {(trigger) => <div data-testid="brand">{trigger}</div>}
    </QuickShortcutsMenu>,
  );

describe('QuickShortcutsMenu', () => {
  it('shows no button with nothing to list', () => {
    renderMenu({});
    expect(
      screen.queryByRole('button', { name: 'Quick shortcuts' }),
    ).not.toBeInTheDocument();
  });

  it('lists the apps above the links, both in a new tab', async () => {
    const user = userEvent.setup();
    renderMenu({ apps, links });
    await user.click(screen.getByRole('button', { name: 'Quick shortcuts' }));

    expect(screen.getByText('Apps')).toBeInTheDocument();
    expect(screen.getByText('Links')).toBeInTheDocument();
    const app = screen.getByRole('menuitem', { name: /Calls for providers/ });
    expect(app).toHaveAttribute('href', '/provider-calls/');
    expect(app).toHaveAttribute('target', '_blank');
    const link = screen.getByRole('menuitem', { name: /Status page/ });
    expect(link).toHaveAttribute('href', 'https://status.example.org/');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('lists the links alone, without headings, as before', async () => {
    const user = userEvent.setup();
    renderMenu({ links });
    await user.click(screen.getByRole('button', { name: 'Quick shortcuts' }));

    expect(screen.getByRole('menuitem', { name: /Status page/ })).toBeVisible();
    expect(screen.queryByText('Apps')).not.toBeInTheDocument();
    expect(screen.queryByText('Links')).not.toBeInTheDocument();
  });

  it('shows an app by its icon, and by its initials without a known one', async () => {
    const user = userEvent.setup();
    renderMenu({ apps });
    await user.click(screen.getByRole('button', { name: 'Quick shortcuts' }));

    // An icon tile adds no text: the row reads as the title alone. The
    // initials avatar of an app without a known icon comes first.
    expect(
      screen.getByRole('menuitem', { name: /Calls for providers/ }),
    ).toHaveTextContent(/^Calls for providers/);
    expect(
      screen.getByRole('menuitem', { name: /Some tool/ }),
    ).toHaveTextContent(/^ST\s*Some tool/);
  });
});
