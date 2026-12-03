import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SidebarProvider } from 'waldur-ui';

import { ScopeSectionsNav } from './ScopeSectionsNav';

const sections = [
  { key: 'overview' as const, label: 'Overview', icon: null },
  { key: 'keys' as const, label: 'API keys', icon: null },
];
const scopes = [
  { id: 'p1', title: 'Alpha' },
  { id: 'p2', title: 'Beta' },
];

const renderNav = (onSelect = vi.fn()) => {
  render(
    <SidebarProvider>
      <ScopeSectionsNav
        label="PROJECTS"
        scopes={scopes}
        sections={sections}
        activeScopeId="p1"
        activeSection="keys"
        onSelect={onSelect}
      />
    </SidebarProvider>,
  );
  return onSelect;
};

describe('ScopeSectionsNav', () => {
  it('opens the active scope on its sections', () => {
    renderNav();
    expect(screen.getByText('PROJECTS')).toBeInTheDocument();
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
    expect(screen.getByText('Overview')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'API keys' })).toHaveAttribute(
      'data-active',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Overview' })).toHaveAttribute(
      'data-active',
      'false',
    );
  });

  it('moves to a section of the active scope', async () => {
    const onSelect = renderNav();
    await userEvent.setup().click(screen.getByText('Overview'));
    expect(onSelect).toHaveBeenCalledWith('p1', 'overview');
  });

  it('opens another scope on its first section', async () => {
    const onSelect = renderNav();
    await userEvent.setup().click(screen.getByText('Beta'));
    expect(onSelect).toHaveBeenCalledWith('p2', 'overview');
  });

  it('draws nothing without scopes', () => {
    const { container } = render(
      <ScopeSectionsNav
        label="PROJECTS"
        scopes={[]}
        sections={sections}
        onSelect={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('offers its add action above the scopes, and with none yet', async () => {
    const onAdd = vi.fn();
    render(
      <SidebarProvider>
        <ScopeSectionsNav
          label="PROJECTS"
          scopes={[]}
          sections={sections}
          onSelect={vi.fn()}
          addAction={{ label: 'Add project', onClick: onAdd }}
        />
      </SidebarProvider>,
    );
    await userEvent.setup().click(screen.getByText('Add project'));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});
