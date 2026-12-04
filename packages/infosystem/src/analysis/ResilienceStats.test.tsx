import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  LAB_ANALYSIS,
  LAB_AVAILABILITY,
  PRE_SITE_AVAILABILITY,
} from './fixtures/labAvailability';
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

  describe('calculated availability', () => {
    const withAvailability = (change = {}, link?) =>
      getResilienceStats(
        {
          ...LAB_ANALYSIS,
          availability: { ...LAB_AVAILABILITY, ...change },
        } as any,
        link,
      );

    it('shows a known figure, its downtime, what limits it and the missed target', () => {
      const [, , availability] = withAvailability();
      expect(availability.value).toBe('99.85%');
      expect(availability.tone).toBe('danger');
      renderFooter(availability.footer);
      expect(
        screen.getByText('≈ 13 h 9 m down a year · limited by is-db'),
      ).toBeInTheDocument();
      expect(screen.getByText('Misses 99.90%')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'How is this calculated?' }),
      ).toBeInTheDocument();
    });

    it('names the site that limits the service', () => {
      const [, , availability] = withAvailability({
        limiting_component: null,
        limiting_site: 'lab-cloud',
      });
      renderFooter(availability.footer);
      expect(
        screen.getByText(
          '≈ 13 h 9 m down a year · limited by the site lab-cloud',
        ),
      ).toBeInTheDocument();
    });

    it('still reads a backend without site factors', () => {
      const [, , availability] = withAvailability({
        ...PRE_SITE_AVAILABILITY,
      });
      expect(availability.value).toBe('99.75%');
      renderFooter(availability.footer);
      expect(
        screen.getByText('≈ 21 h 54 m down a year · limited by is-db'),
      ).toBeInTheDocument();
    });

    it('says when the target is met', () => {
      const [, , availability] = withAvailability({
        target: 0.995,
        meets_target: true,
      });
      expect(availability.tone).toBe('success');
      renderFooter(availability.footer);
      expect(screen.getByText('Meets 99.50%')).toBeInTheDocument();
    });

    it('shows no target badge and no tone without a target', () => {
      const [, , availability] = withAvailability({
        target: null,
        meets_target: null,
      });
      expect(availability.tone).toBeUndefined();
      renderFooter(availability.footer);
      expect(screen.queryByText(/Meets|Misses/)).not.toBeInTheDocument();
    });

    it('gives an upper bound when promises are missing', () => {
      const [, , availability] = withAvailability({
        status: 'partial',
        value: null,
        at_most: 0.9985,
        meets_target: null,
        downtime: null,
        missing_promises: [
          { offering: 'Block storage', components: ['is-db'] },
        ],
      });
      expect(availability.value).toBe('≤ 99.85% (partial)');
      renderFooter(availability.footer);
      expect(
        screen.getByText('≥ 13 h 8 m down a year · limited by is-db'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('1 offering promises no availability'),
      ).toBeInTheDocument();
      expect(screen.getByText('Block storage')).toBeInTheDocument();
    });

    it('says "Unknown" when nothing on the path has a promise', () => {
      const [, , availability] = withAvailability({
        status: 'unknown',
        value: null,
        at_most: null,
        meets_target: null,
        downtime: null,
        limiting_component: null,
      });
      expect(availability.value).toBe('Unknown');
    });

    it('leaves the dialog link out of a tile that links elsewhere', () => {
      const [, , availability] = withAvailability({}, { to: 'somewhere' });
      renderFooter(availability.footer);
      expect(
        screen.queryByRole('button', { name: 'How is this calculated?' }),
      ).not.toBeInTheDocument();
    });

    it('names each single point of failure with its reason', () => {
      const [, spof] = withAvailability();
      expect(spof.value).toBe(2);
      renderFooter(spof.footer);
      expect(screen.getByText('is-db (single copy)')).toBeInTheDocument();
      expect(screen.getByText('is-web (single site)')).toBeInTheDocument();
    });
  });
});
