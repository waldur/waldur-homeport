import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  FILTER_FROM,
  organizationScopes,
  ScopeSwitcher,
} from './ScopeSwitcher';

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

  it('shows the caption above the name, single scope or not', () => {
    const { rerender } = render(
      <ScopeSwitcher
        label="Providers"
        caption="Service provider"
        scopes={scopes}
        selectedId="o1"
        onSelect={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('button', {
        name: /Service provider.*Demo Organization/,
      }),
    ).toBeInTheDocument();
    rerender(
      <ScopeSwitcher
        label="Providers"
        caption="Service provider"
        scopes={scopes.slice(0, 1)}
        selectedId="o1"
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByText('Service provider')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('has no filter for a short list', async () => {
    render(
      <ScopeSwitcher
        label="Providers"
        scopes={scopes}
        selectedId="o1"
        onSelect={vi.fn()}
      />,
    );
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /Demo Organization/ }));
    await screen.findByText('Providers');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('narrows a long list by name, keeping typed letters in the field', async () => {
    const many = Array.from({ length: FILTER_FROM }, (_, index) => ({
      id: `p${index}`,
      name: index === 7 ? 'Northern Centre' : `Provider ${index}`,
    }));
    const onSelect = vi.fn();
    render(
      <ScopeSwitcher
        label="Providers"
        scopes={many}
        selectedId="p0"
        onSelect={onSelect}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Provider 0/ }));
    const field = await screen.findByRole('textbox', {
      name: 'Filter Providers',
    });
    await user.click(field);
    await user.type(field, 'north');
    expect(field).toHaveValue('north');
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(1);
    await user.click(
      screen.getByRole('menuitemradio', { name: 'Northern Centre' }),
    );
    expect(onSelect).toHaveBeenCalledWith('p7');
  });

  it('lets the keyboard filter and pick: focus starts in the field, ArrowDown enters the list', async () => {
    const many = Array.from({ length: FILTER_FROM }, (_, index) => ({
      id: `p${index}`,
      name: index === 7 ? 'Northern Centre' : `Provider ${index}`,
    }));
    const onSelect = vi.fn();
    render(
      <ScopeSwitcher
        label="Providers"
        scopes={many}
        selectedId="p0"
        onSelect={onSelect}
      />,
    );
    const user = userEvent.setup();
    screen.getByRole('button', { name: /Provider 0/ }).focus();
    await user.keyboard('{Enter}');
    const field = await screen.findByRole('textbox', {
      name: 'Filter Providers',
    });
    await waitFor(() => expect(field).toHaveFocus());
    await user.keyboard('north');
    await user.keyboard('{ArrowDown}');
    expect(
      screen.getByRole('menuitemradio', { name: 'Northern Centre' }),
    ).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith('p7');
  });

  it('starts with an empty filter each time the menu opens', async () => {
    const many = Array.from({ length: FILTER_FROM }, (_, index) => ({
      id: `p${index}`,
      name: `Provider ${index}`,
    }));
    render(
      <ScopeSwitcher
        label="Providers"
        scopes={many}
        selectedId="p0"
        onSelect={vi.fn()}
      />,
    );
    const user = userEvent.setup();
    const trigger = screen.getByRole('button', { name: /Provider 0/ });
    await user.click(trigger);
    await user.type(
      await screen.findByRole('textbox', { name: 'Filter Providers' }),
      '9',
    );
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(1);
    await user.keyboard('{Escape}');
    await user.click(trigger);
    expect(
      await screen.findByRole('textbox', { name: 'Filter Providers' }),
    ).toHaveValue('');
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(FILTER_FROM);
  });

  it('says so when nothing matches', async () => {
    const many = Array.from({ length: FILTER_FROM }, (_, index) => ({
      id: `p${index}`,
      name: `Provider ${index}`,
    }));
    render(
      <ScopeSwitcher
        label="Providers"
        scopes={many}
        selectedId="p0"
        onSelect={vi.fn()}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Provider 0/ }));
    const field = await screen.findByRole('textbox');
    await user.click(field);
    await user.type(field, 'zzz');
    expect(screen.queryAllByRole('menuitemradio')).toHaveLength(0);
    expect(screen.getByText('Nothing matches “zzz”.')).toBeInTheDocument();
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
