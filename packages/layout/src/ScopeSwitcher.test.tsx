import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { organizationScopes, ScopeSwitcher } from './ScopeSwitcher';

const scopes = [
  { id: 'o1', name: 'Demo Organization' },
  { id: 'o2', name: 'Research Lab' },
];

describe('ScopeSwitcher', () => {
  it('shows the selected scope and switches to another', async () => {
    const onSelect = vi.fn();
    render(
      <ScopeSwitcher
        label="Organisations"
        scopes={scopes}
        selectedId="o1"
        onSelect={onSelect}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByText('DO')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Demo Organization/ }));
    expect(await screen.findByText('Organisations')).toBeInTheDocument();
    await user.click(
      screen.getByRole('menuitemradio', { name: 'Research Lab' }),
    );
    expect(onSelect).toHaveBeenCalledWith('o2');
  });

  it('shows a single scope as its name, not a control', () => {
    render(
      <ScopeSwitcher
        label="Organisations"
        scopes={scopes.slice(0, 1)}
        selectedId="o1"
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByText('Demo Organization')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the placeholder without a selection, and lists the scopes', async () => {
    const onSelect = vi.fn();
    render(
      <ScopeSwitcher
        label="Organisations"
        scopes={scopes}
        onSelect={onSelect}
        placeholder="No organisation"
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /No organisation/ }));
    await user.click(
      screen.getByRole('menuitemradio', { name: 'Research Lab' }),
    );
    expect(onSelect).toHaveBeenCalledWith('o2');
  });

  it('draws nothing without a selection', () => {
    const { container } = render(
      <ScopeSwitcher
        label="Organisations"
        scopes={scopes}
        onSelect={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('organizationScopes', () => {
  it('lists each project’s organisation once, by name', () => {
    expect(
      organizationScopes([
        { customer_uuid: 'o2', customer_name: 'Research Lab' },
        { customer_uuid: 'o1', customer_name: 'Demo Organization' },
        { customer_uuid: 'o2', customer_name: 'Research Lab' },
        {},
      ]),
    ).toEqual([
      { id: 'o1', name: 'Demo Organization' },
      { id: 'o2', name: 'Research Lab' },
    ]);
  });
});
