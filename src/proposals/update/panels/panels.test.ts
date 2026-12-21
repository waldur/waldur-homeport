import { describe, expect, it } from 'vitest';

import { panelRequestBody } from './CallPanelFormDialog';
import {
  formatPanelChairs,
  formatPanelDomains,
  getPanelRowActions,
  roundChairOf,
} from './utils';

const seats = [
  {
    round_uuid: 'r1',
    round_name: 'Cut-off 1',
    chair_uuid: 'u1',
    chair_name: 'Ada',
  },
  {
    round_uuid: 'r2',
    round_name: 'Cut-off 2',
    chair_uuid: 'u2',
    chair_name: 'Ben',
  },
];

describe('formatPanelChairs', () => {
  it("lists each round's chair on a per-round call", () => {
    expect(
      formatPanelChairs({ chair_name: null, round_chairs: seats }, true),
    ).toBe('Cut-off 1: Ada, Cut-off 2: Ben');
  });

  it("shows the panel's own chair on a call-wide team", () => {
    expect(
      formatPanelChairs({ chair_name: 'Cy', round_chairs: [] }, false),
    ).toBe('Cy');
  });

  it('is empty when no round names a chair', () => {
    expect(
      formatPanelChairs({ chair_name: null, round_chairs: [] }, true),
    ).toBe('');
  });
});

describe('roundChairOf', () => {
  it("finds the round's chair", () => {
    expect(roundChairOf({ round_chairs: seats }, 'r2')).toBe('u2');
  });

  it('is null for a round without one', () => {
    expect(roundChairOf({ round_chairs: seats }, 'r3')).toBeNull();
  });
});

describe('formatPanelDomains', () => {
  it('lists domains, then sub-domains, by code and name', () => {
    expect(
      formatPanelDomains({
        science_domain_details: [{ uuid: 'a', code: '1', name: 'Physics' }],
        science_sub_domain_details: [
          { uuid: 'b', code: '2.3', name: 'Materials' },
          { uuid: 'c', code: '', name: 'Uncoded' },
        ],
      }),
    ).toBe('1 Physics, 2.3 Materials, Uncoded');
  });

  it('is empty for a panel covering nothing', () => {
    expect(
      formatPanelDomains({
        science_domain_details: [],
        science_sub_domain_details: [],
      }),
    ).toBe('');
  });
});

describe('panelRequestBody', () => {
  const values = {
    name: '  Physics ',
    description: '',
    order: 2,
    science_domains: ['d1'],
    science_sub_domains: [],
    members: ['u1', 'u2'],
    chair: 'u1',
  };

  it('sends the chair when it is a member', () => {
    expect(panelRequestBody(values)).toEqual({
      name: 'Physics',
      description: '',
      order: 2,
      science_domains: ['d1'],
      science_sub_domains: [],
      members: ['u1', 'u2'],
      chair: 'u1',
    });
  });

  it('drops a chair taken off the members', () => {
    expect(panelRequestBody({ ...values, members: ['u2'] }).chair).toBeNull();
  });
});

describe('getPanelRowActions', () => {
  it('offers the sheets only to those who may export the call', () => {
    expect(getPanelRowActions({ canExport: false, isReadOnly: false })).toEqual(
      ['edit', 'delete'],
    );
    expect(getPanelRowActions({ canExport: true, isReadOnly: false })).toEqual([
      'export',
      'edit',
      'delete',
    ]);
  });

  it('keeps the sheets on a call that can no longer change', () => {
    expect(getPanelRowActions({ canExport: true, isReadOnly: true })).toEqual([
      'export',
    ]);
    expect(getPanelRowActions({ canExport: false, isReadOnly: true })).toEqual(
      [],
    );
  });
});
