import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { TemplateUsagePolicy } from './TemplateUsagePolicy';

const document = (policy?: Record<string, unknown>) => ({
  components: [{ type: 'node' }],
  ...(policy ? { slurm_periodic_usage_policy: policy } : {}),
});

describe('TemplateUsagePolicy', () => {
  it('shows nothing for a template without a policy', () => {
    renderWithProviders(<TemplateUsagePolicy document={document()} />);
    expect(screen.queryByTestId('template-usage-policy')).toBeNull();
  });

  it('names the actions, the limit type and the component limits', () => {
    renderWithProviders(
      <TemplateUsagePolicy
        document={document({
          apply_to_all: true,
          actions: 'notify_organization_owners,request_slurm_resource_pausing',
          limit_type: 'GrpTRESMins',
          grace_ratio: 0.3,
          carryover_enabled: true,
          component_limits_set: [{ type: 'node', limit: 1000 }],
          tres_billing_enabled: true,
          tres_billing_weights: { CPU: 0.015625, GPU: 0.25 },
          qos_strategy: 'threshold',
        })}
      />,
    );
    const policy = screen.getByTestId('template-usage-policy');
    expect(policy).toHaveTextContent('Periodic usage policy');
    expect(policy).toHaveTextContent('Every organization');
    expect(policy).toHaveTextContent(
      'Notify organization owners, Request SLURM resource pausing (blocked QoS)',
    );
    expect(policy).toHaveTextContent('Group TRES Minutes');
    expect(policy).toHaveTextContent('0.3');
    expect(screen.getByText('1000')).toBeInTheDocument();
    expect(policy).toHaveTextContent('CPU: 0.015625');
    expect(policy).toHaveTextContent('GPU: 0.25');
    expect(policy).toHaveTextContent('threshold');
  });

  it('says a policy not applied to all applies to nobody yet', () => {
    renderWithProviders(
      <TemplateUsagePolicy
        document={document({
          apply_to_all: false,
          actions: 'notify_organization_owners',
        })}
      />,
    );
    expect(
      screen.getByText(
        'No organization until organization groups are added to the policy',
      ),
    ).toBeInTheDocument();
  });

  it('shows an action it has no label for by its name', () => {
    renderWithProviders(
      <TemplateUsagePolicy
        document={document({ apply_to_all: true, actions: 'some_new_action' })}
      />,
    );
    expect(screen.getByText('some_new_action')).toBeInTheDocument();
  });
});
