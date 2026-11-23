import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { getResilienceStats, NameChips } from './ResilienceStats';

const component = (name: string, role: string) =>
  ({ uuid: `uuid-${name}`, name, role, details_hidden: false }) as any;

const analysis = (overrides = {}) =>
  ({
    components: [
      component('api', 'application'),
      component('api volumes', 'other'),
      component('db', 'database'),
      component('db volumes', 'other'),
    ],
    sites: [],
    components_without_site: ['api', 'api volumes', 'db', 'db volumes'],
    single_points_of_failure: ['db', 'db volumes'],
    availability: { status: 'unknown', reason: '', missing_promises: [] },
    ...overrides,
  }) as any;

const renderFooter = (footer) => render(<div>{footer}</div>);

describe('NameChips', () => {
  it('shows at most three names and counts the rest', () => {
    render(<NameChips names={['a', 'b', 'c', 'd', 'e']} />);
    expect(screen.getByText('a')).toBeInTheDocument();
    expect(screen.getByText('c')).toBeInTheDocument();
    expect(screen.queryByText('d')).not.toBeInTheDocument();
    expect(screen.getByText('+2 more')).toBeInTheDocument();
    // The hidden names still reach a screen reader.
    expect(screen.getByText(': d, e')).toBeInTheDocument();
  });

  it('has no "more" chip for three names or fewer', () => {
    render(<NameChips names={['a', 'b', 'c']} />);
    expect(screen.queryByText(/more/)).not.toBeInTheDocument();
  });
});

describe('getResilienceStats', () => {
  it('says "No known site" and counts the unmapped components once', () => {
    const [sites] = getResilienceStats(analysis());
    expect(sites.value).toBe('No known site');
    renderFooter(sites.footer);
    expect(
      screen.getByText('2 components have no site mapping'),
    ).toBeInTheDocument();
    // A count, not the list.
    expect(screen.queryByText('api')).not.toBeInTheDocument();
  });

  it('counts one unmapped component in the singular', () => {
    const [sites] = getResilienceStats(
      analysis({ sites: ['EE02'], components_without_site: ['api volumes'] }),
    );
    expect(sites.value).toBe(1);
    renderFooter(sites.footer);
    expect(screen.getByText('EE02')).toBeInTheDocument();
    expect(
      screen.getByText('1 component has no site mapping'),
    ).toBeInTheDocument();
  });

  it('lists a machine once when its volumes are a single point too', () => {
    const [, spof] = getResilienceStats(analysis());
    expect(spof.value).toBe(1);
    expect(spof.tone).toBe('danger');
    renderFooter(spof.footer);
    expect(screen.getByText('db')).toBeInTheDocument();
    expect(screen.queryByText('db volumes')).not.toBeInTheDocument();
  });

  it('counts the offerings without a promise, naming a few', () => {
    const [, , availability] = getResilienceStats(
      analysis({
        availability: {
          status: 'unknown',
          reason: '',
          missing_promises: ['VMs', 'Volumes', 'Backup', 'Network'],
        },
      }),
    );
    expect(availability.value).toBe('Unknown');
    renderFooter(availability.footer);
    expect(
      screen.getByText('4 offerings promise no availability'),
    ).toBeInTheDocument();
    expect(screen.getByText('+1 more')).toBeInTheDocument();
  });
});
