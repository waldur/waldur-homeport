import { describe, expect, it } from 'vitest';
import type { Component } from 'waldur-js-client';

import {
  countVisibleBindings,
  describeSelector,
  formatExpectedRange,
  getChangeRowProblem,
  getEstimateErrorMessages,
  getEstimateRefusal,
  getTotalLabels,
  toComponentFormValues,
  toComponentPayload,
  toEstimateChange,
} from './utils';

describe('describeSelector', () => {
  it('says a manual selector binds by hand', () => {
    expect(describeSelector({ type: 'manual' })).toEqual(['Bound by hand']);
  });

  it('names the parts of a resource selector, preferring known names', () => {
    expect(
      describeSelector(
        {
          type: 'resource',
          offering_uuid: 'o1',
          plan_uuid: 'p1',
          project_uuid: 'pr1',
          name_glob: 'db-*',
        },
        { offering: 'VMs', plan: 'Small' },
      ),
    ).toEqual(['Offering: VMs', 'Plan: Small', 'Project: pr1', 'Name: db-*']);
  });

  it('says a resource selector without filters matches anything', () => {
    expect(describeSelector({ type: 'resource' })).toEqual(['Any resource']);
  });

  it('is empty without a selector', () => {
    expect(describeSelector({})).toEqual([]);
  });
});

describe('formatExpectedRange', () => {
  it.each([
    [null, null, null],
    [2, 2, '2'],
    [1, 3, '1–3'],
    [1, null, '≥ 1'],
    [null, 4, '≤ 4'],
  ])('%s..%s → %s', (min, max, expected) => {
    expect(formatExpectedRange(min, max)).toBe(expected);
  });
});

describe('toComponentPayload', () => {
  it('builds a resource selector from the filled filters only', () => {
    expect(
      toComponentPayload({
        name: 'db',
        role: 'database',
        kind: 'bound',
        selector_type: 'resource',
        offering: { uuid: 'o1', name: 'VMs' },
        plan: 'p1',
        name_glob: ' ',
        expected_min: '2',
        expected_max: '',
      }),
    ).toEqual({
      name: 'db',
      description: '',
      role: 'database',
      kind: 'bound',
      selector: { type: 'resource', offering_uuid: 'o1', plan_uuid: 'p1' },
      expected_min: 2,
      expected_max: null,
      intended_plan: null,
      declared: {},
    });
  });

  it('drops a plan filter without its offering', () => {
    expect(
      toComponentPayload({
        name: 'x',
        kind: 'bound',
        selector_type: 'resource',
        plan: 'p1',
      }).selector,
    ).toEqual({ type: 'resource' });
  });

  it('sends a manual selector', () => {
    expect(
      toComponentPayload({ name: 'x', kind: 'bound', selector_type: 'manual' })
        .selector,
    ).toEqual({ type: 'manual' });
  });

  it('gives a planned component its plan and no selector', () => {
    const payload = toComponentPayload({
      name: 'cache',
      kind: 'planned',
      offering: { uuid: 'o1' },
      plan: 'p2',
    });
    expect(payload.intended_plan).toBe('p2');
    expect(payload.selector).toEqual({});
    expect(payload.declared).toEqual({});
  });

  it('stores declared availability as a fraction', () => {
    const payload = toComponentPayload({
      name: 'dns',
      kind: 'external',
      availability: '99.5',
      window: 'year',
      jurisdiction: 'EE',
    });
    expect(payload.declared).toEqual({
      availability: 0.995,
      window: 'year',
      jurisdiction: 'EE',
    });
    expect(payload.selector).toEqual({});
    expect(payload.intended_plan).toBeNull();
  });
});

describe('toComponentFormValues', () => {
  it('reads an external component back as percent', () => {
    const values = toComponentFormValues({
      uuid: 'c1',
      name: 'dns',
      kind: 'external',
      declared: { availability: 0.995, window: 'year' },
    } as unknown as Component);
    expect(values.availability).toBe(99.5);
    expect(values.window).toBe('year');
  });

  it('round-trips a resource selector', () => {
    const component = {
      uuid: 'c1',
      name: 'db',
      kind: 'bound',
      role: 'database',
      selector: {
        type: 'resource',
        offering_uuid: 'o1',
        plan_uuid: 'p1',
        name_glob: 'db-*',
      },
      expected_min: 1,
      expected_max: 2,
      declared: {},
    } as unknown as Component;
    const payload = toComponentPayload(
      toComponentFormValues(component, { offering: { uuid: 'o1' } }),
    );
    expect(payload.selector).toEqual(component.selector);
    expect(payload.expected_min).toBe(1);
    expect(payload.expected_max).toBe(2);
  });
});

describe('toEstimateChange', () => {
  it('sends only typed limits of a resize', () => {
    expect(
      toEstimateChange({
        key: '1',
        action: 'resize',
        resource: 'r1',
        limits: { cores: '4', ram: '' },
      }),
    ).toEqual({ action: 'resize', resource: 'r1', limits: { cores: 4 } });
  });

  it('maps a switch to resource and plan', () => {
    expect(
      toEstimateChange({
        key: '1',
        action: 'switch',
        resource: 'r1',
        plan: 'p2',
        limits: {},
      }),
    ).toEqual({ action: 'switch', resource: 'r1', plan: 'p2' });
  });

  it('adds a planned component without its plan', () => {
    expect(
      toEstimateChange({
        key: '1',
        action: 'add',
        addFrom: 'component',
        component: 'c1',
        plan: 'ignored',
        project: 'pr1',
        name: '',
        limits: {},
      }),
    ).toEqual({ action: 'add', component: 'c1', project: 'pr1' });
  });

  it('adds from a plan with limits and a name', () => {
    expect(
      toEstimateChange({
        key: '1',
        action: 'add',
        addFrom: 'plan',
        plan: 'p1',
        name: 'extra',
        limits: { cores: 2 },
      }),
    ).toEqual({
      action: 'add',
      plan: 'p1',
      name: 'extra',
      limits: { cores: 2 },
    });
  });

  it('maps a removal to its resource', () => {
    expect(
      toEstimateChange({ key: '1', action: 'remove', resource: 'r1' }),
    ).toEqual({ action: 'remove', resource: 'r1' });
  });
});

describe('getChangeRowProblem', () => {
  it('asks for a resource first', () => {
    expect(getChangeRowProblem({ key: '1', action: 'remove' })).toBe(
      'Choose a resource.',
    );
  });

  it('asks for a limit on a resize', () => {
    expect(
      getChangeRowProblem({ key: '1', action: 'resize', resource: 'r1' }),
    ).toBe('Enter at least one limit.');
  });

  it('accepts a complete addition', () => {
    expect(
      getChangeRowProblem({
        key: '1',
        action: 'add',
        addFrom: 'component',
        component: 'c1',
      }),
    ).toBeNull();
  });
});

describe('getEstimateErrorMessages', () => {
  it('reads the changes messages of a 400', () => {
    expect(
      getEstimateErrorMessages({
        changes: ['A resize needs a resource bound to this infosystem.'],
      }),
    ).toEqual(['A resize needs a resource bound to this infosystem.']);
  });

  it('reads nested field errors', () => {
    expect(
      getEstimateErrorMessages({
        changes: [{ plan: ['Invalid pk.'] }, {}],
      }),
    ).toEqual(['Invalid pk.']);
  });
});

describe('getTotalLabels', () => {
  it('calls totals partial when something was not estimated', () => {
    expect(getTotalLabels(true).monthly).toBe('Known monthly costs');
    expect(getTotalLabels(true).yearly).toBe('Known yearly costs');
  });

  it('keeps plain titles when everything was priced', () => {
    expect(getTotalLabels(false).monthly).toBe('Monthly');
  });
});

describe('countVisibleBindings', () => {
  it('counts the bindings of the components the user sees', () => {
    expect(
      countVisibleBindings([
        { details_hidden: false, count: 2 },
        { details_hidden: true, count: null },
        { details_hidden: false, count: 0 },
      ]),
    ).toBe(2);
  });
});

describe('getEstimateRefusal', () => {
  it('reads the reason of a 403', () => {
    expect(
      getEstimateRefusal({
        status: 403,
        detail: 'Prices are not shown in this portal.',
      }),
    ).toBe('Prices are not shown in this portal.');
  });

  it('is null for any other error', () => {
    expect(getEstimateRefusal({ status: 400, changes: ['x'] })).toBeNull();
    expect(getEstimateRefusal(null)).toBeNull();
  });
});
