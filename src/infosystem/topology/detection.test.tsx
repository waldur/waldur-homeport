import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import {
  ConnectionEvidence,
  describeBroadRule,
  DetectionNotices,
  formatVia,
  toDetectionReport,
} from './detection';

const RULE = {
  id: 'r-1',
  security_group: 'postgres',
  protocol: 'tcp',
  from_port: 5432,
  to_port: 5432,
  cidr: '10.10.3.0/24',
  via: { network: 'analytics-net', subnet: 'analytics-subnet' },
  egress: 'default',
};

const BROAD = {
  to_component: 'analytics-postgres',
  port: 5432,
  protocol: 'tcp',
  cidr: '10.10.3.0/24',
  security_group: 'postgres',
  sources_count: 3,
  summarized: false,
};

const hint = (port: number | null, reason: string) => ({
  from_component: 'jupyterhub',
  to_component: 'analytics-postgres',
  port,
  protocol: port ? 'tcp' : null,
  confidence: 'low',
  reason,
  rule: { security_group: 'postgres', remote_group: 'notebooks' },
  via: null,
});

describe('formatVia', () => {
  it('names the network and subnet, the network, or the router', () => {
    expect(formatVia({ network: 'net', subnet: 'sub' })).toBe(
      'via network net / subnet sub',
    );
    expect(formatVia({ network: 'net' })).toBe('via network net');
    expect(formatVia({ router: 'r1', subnet: 'a', to_subnet: 'b' })).toBe(
      'via router r1, from subnet a to b',
    );
    expect(formatVia({ router: 'r1' })).toBe('via router r1');
    expect(formatVia(null)).toBeNull();
  });
});

describe('ConnectionEvidence', () => {
  it('lists each rule with its ingress and egress side, and why it is weak', () => {
    renderWithProviders(
      <ConnectionEvidence
        detail={{
          confidence: 'low',
          reason: 'rule admits the whole subnet/range',
          via: RULE.via,
          rules: [
            RULE,
            {
              ...RULE,
              id: 'r-2',
              cidr: undefined,
              remote_group: 'etl',
              egress: {
                security_group: 'etl',
                protocol: 'tcp',
                from_port: 5432,
                to_port: 5432,
                remote_group: 'postgres',
              },
            },
          ],
        }}
      />,
    );
    const evidence = screen.getByTestId('connection-evidence');
    expect(evidence).toHaveTextContent(
      'via network analytics-net / subnet analytics-subnet',
    );
    expect(evidence).toHaveTextContent(
      'Weak: the rule admits a whole subnet or range',
    );
    const [first, second] = screen.getAllByTestId('connection-rule');
    expect(first).toHaveTextContent(
      'Ingress: postgres admits 10.10.3.0/24 on tcp/5432',
    );
    expect(first).toHaveTextContent(
      'Egress: the default egress rule lets any traffic out',
    );
    expect(second).toHaveTextContent(
      'Ingress: postgres admits group etl on tcp/5432',
    );
    expect(second).toHaveTextContent(
      'Egress: etl lets out to group postgres on tcp/5432',
    );
  });
});

describe('DetectionNotices', () => {
  it('says a broad rule makes its connections uncertain', () => {
    expect(describeBroadRule(BROAD)).toBe(
      'analytics-postgres admits 10.10.3.0/24 on port 5432 from 3 components: connections from it are uncertain.',
    );
  });

  it('says none were suggested from a summarized rule', () => {
    renderWithProviders(
      <DetectionNotices
        report={toDetectionReport({
          broad_rules: [{ ...BROAD, sources_count: 8, summarized: true }],
        })}
      />,
    );
    expect(screen.getByTestId('broad-rule-notice')).toHaveTextContent(
      'analytics-postgres admits 10.10.3.0/24 on port 5432 from 8 components: connections from it are uncertain. None were suggested; add them by hand if they are real.',
    );
  });

  it('warns once per component whose traffic no group filters', () => {
    renderWithProviders(
      <DetectionNotices
        report={toDetectionReport({
          unfiltered_ports: [
            {
              component: 'gw',
              instance: 'gw-1',
              port: 'p1',
              ips: ['10.0.0.1'],
            },
            { component: 'gw', instance: 'gw-1', port: 'p2', ips: [] },
          ],
        })}
      />,
    );
    const [notice] = screen.getAllByTestId('unfiltered-notice');
    expect(screen.getAllByTestId('unfiltered-notice')).toHaveLength(1);
    expect(notice).toHaveTextContent(
      'Traffic to gw is not filtered by security groups: connections to and from it can’t be detected.',
    );
    expect(notice).toHaveTextContent('gw-1 · p1 · 10.0.0.1');
  });

  it('lists the hints folded, and adds one with or without a port', async () => {
    const onAddHint = vi.fn();
    renderWithProviders(
      <DetectionNotices
        report={toDetectionReport({
          hints: [
            hint(5432, 'no shared network or router'),
            hint(null, 'rule admits any port from the group'),
          ],
        })}
        onAddHint={onAddHint}
      />,
    );
    const trigger = screen.getByRole('button', {
      name: /Possible connections not suggested/,
    });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger);
    const [known, unknown] = screen.getAllByTestId('detection-hint');
    expect(known).toHaveTextContent('jupyterhub → analytics-postgres : 5432');
    expect(known).toHaveTextContent('no shared network or router');
    expect(unknown).toHaveTextContent('port unknown');
    expect(unknown).toHaveTextContent(
      'the rule admits any port from the group',
    );

    await userEvent.click(
      within(known).getByRole('button', { name: /as a connection/ }),
    );
    expect(onAddHint).toHaveBeenLastCalledWith(
      expect.objectContaining({ port: 5432 }),
      5432,
    );

    // A port is optional, but must be one when given.
    const add = within(unknown).getByRole('button', {
      name: /as a connection/,
    });
    const port = within(unknown).getByLabelText(/Port for/);
    await userEvent.type(port, '99999');
    expect(add).toBeDisabled();
    await userEvent.clear(port);
    await userEvent.click(add);
    expect(onAddHint).toHaveBeenLastCalledWith(
      expect.objectContaining({ port: null }),
      null,
    );
    await userEvent.type(port, '8888');
    await userEvent.click(add);
    expect(onAddHint).toHaveBeenLastCalledWith(
      expect.objectContaining({ port: null }),
      8888,
    );
  });
});
