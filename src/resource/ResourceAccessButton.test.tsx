import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ResourceAccessButton } from './ResourceAccessButton';

describe('ResourceAccessButton', () => {
  it('offers the link and its copy action as separate menu items', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    render(
      <ResourceAccessButton
        resource={{
          endpoints: [{ name: 'Login node', url: 'ssh://login.example:2222' }],
          username: 'alice',
        }}
        offering={{}}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Access resource' }));

    const link = await screen.findByRole('menuitem', { name: 'Login node' });
    const copy = screen.getByRole('menuitem', {
      name: 'Copy ssh://alice@login.example:2222',
    });
    // Siblings, not one control inside the other (axe nested-interactive).
    expect(link).not.toContainElement(copy);
    expect(copy).not.toContainElement(link);

    await user.click(copy);
    expect(writeText).toHaveBeenCalledWith('ssh alice@login.example -p 2222');
  });

  it('does not link an endpoint that could run script or open another host', async () => {
    const user = userEvent.setup();
    render(
      <ResourceAccessButton
        resource={{
          endpoints: [
            { name: 'Portal', url: 'https://portal.example.com/' },
            {
              name: 'Script',
              url: 'javascript://portal.example.com/%0aalert(1)',
            },
            {
              name: 'Elsewhere',
              url: 'https://evil.example\\@portal.example.com/',
            },
            { name: 'Relative', url: '//evil.example/' },
          ],
        }}
        offering={{}}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Access resource' }));

    const portal = await screen.findByRole('menuitem', { name: 'Portal' });
    expect(portal).toHaveAttribute('href', 'https://portal.example.com/');
    expect(screen.queryByRole('menuitem', { name: 'Script' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Elsewhere' })).toBeNull();
    const notLinked = screen.getAllByTestId('endpoint-not-linked');
    expect(notLinked).toHaveLength(3);
    ['Script', 'Elsewhere', 'Relative'].forEach((name, index) =>
      expect(notLinked[index]).toHaveTextContent(new RegExp(`^${name}`)),
    );
  });
});
