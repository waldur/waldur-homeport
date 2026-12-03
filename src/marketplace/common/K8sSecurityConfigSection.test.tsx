import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { K8sSecurityConfigSection } from './K8sSecurityConfigSection';

// The rules field reads the user's address from the store; only which
// fields are asked for matters here.
vi.mock('./K8sSecurityRulesField', () => ({
  default: ({ field }) => <div>{field.label}</div>,
}));

const renderSection = (props = {}) =>
  renderWithProviders(
    <K8sSecurityConfigSection
      publicAccessRules={[]}
      onPublicAccessRulesChange={vi.fn()}
      administrativeAccessRules={[]}
      onAdministrativeAccessRulesChange={vi.fn()}
      egressRules={[]}
      onEgressRulesChange={vi.fn()}
      {...props}
    />,
  );

describe('K8sSecurityConfigSection', () => {
  it('asks for both kinds of access rules by default', () => {
    renderSection();

    expect(screen.getByText('Public access rules')).toBeInTheDocument();
    expect(screen.getByText('Administrative access rules')).toBeInTheDocument();
  });

  it('leaves out a kind the offering turned off', () => {
    renderSection({ publicAccessRulesEnabled: false });

    expect(screen.queryByText('Public access rules')).not.toBeInTheDocument();
    expect(screen.getByText('Administrative access rules')).toBeInTheDocument();
  });

  it('keeps showing stored rules of a kind turned off, to be removed', () => {
    renderSection({
      publicAccessRulesEnabled: false,
      publicAccessRules: [{ cidr: '10.0.0.0/8' }],
    });

    expect(screen.getByText('Public access rules')).toBeInTheDocument();
    expect(
      screen.getByText(
        'This offering no longer accepts public access rules. Remove them to save the cluster.',
      ),
    ).toBeInTheDocument();
  });

  it('is not shown when nothing is left to ask', () => {
    renderSection({
      publicAccessRulesEnabled: false,
      administrativeAccessRulesEnabled: false,
    });

    expect(
      screen.queryByText('Security configuration'),
    ).not.toBeInTheDocument();
  });
});
