import { DateTime } from 'luxon';
import { describe, expect, it, onTestFinished } from 'vitest';
import { configureApiClient } from 'waldur-api-client';

import {
  availabilityAnswerBody,
  availabilityStatus,
  countUnanswered,
  firstUnanswered,
} from './availability';
import {
  declaredRelationships,
  defaultValidUntil,
  disclosureState,
  describeRelationship,
  disclosureBody,
  defaultScope,
  GENERAL_SCOPE,
} from './disclosures';

describe('availability', () => {
  it('counts the office decision over the expert’s answer', () => {
    expect(
      availabilityStatus({
        office_decision: 'unavailable',
        expert_answer: 'available',
      }),
    ).toBe('unavailable');
    expect(
      availabilityStatus({ office_decision: null, expert_answer: 'available' }),
    ).toBe('available');
    expect(
      availabilityStatus({ office_decision: null, expert_answer: null }),
    ).toBe('unanswered');
  });

  it('counts the rounds nobody has answered for', () => {
    expect(
      countUnanswered([
        { office_decision: null, expert_answer: null },
        { office_decision: 'available', expert_answer: null },
        { office_decision: null, expert_answer: 'unavailable' },
      ] as any),
    ).toBe(1);
  });

  it('offers the soonest unanswered cut-off that is still ahead', () => {
    const now = new Date('2026-12-21T12:00:00Z');
    const row = (uuid: string, cutoff: string, answer = null) =>
      ({
        round_uuid: uuid,
        round_cutoff_time: cutoff,
        office_decision: null,
        expert_answer: answer,
      }) as any;
    const past = row('past', '2026-03-06T00:00:00Z');
    const answered = row('answered', '2027-01-10T00:00:00Z', 'available');
    const next = row('next', '2027-01-20T00:00:00Z');
    expect(firstUnanswered([past, answered, next], now)).toBe(next);
    expect(firstUnanswered([past], now)).toBeUndefined();
  });

  it('sends the answer as a boolean with the note trimmed', () => {
    expect(
      availabilityAnswerBody('r1', {
        available: 'unavailable',
        note: '  away in May ',
      }),
    ).toEqual({ round_uuid: 'r1', available: false, note: 'away in May' });
  });
});

describe('disclosures', () => {
  it('starts on the one call the expert serves, general with none, and nothing with several', () => {
    expect(defaultScope([{ value: 'call-1' }])).toBe('call-1');
    expect(defaultScope([])).toBe(GENERAL_SCOPE);
    expect(defaultScope([{ value: 'call-1' }, { value: 'call-2' }])).toBe(
      undefined,
    );
  });

  it('files a disclosure that declares nothing, certifying no conflict', () => {
    configureApiClient({ apiEndpoint: 'https://api.example.org/' });
    onTestFinished(() => configureApiClient(undefined as never));
    expect(
      disclosureBody({
        scope: 'call-1',
        valid_until: '2027-12-20',
        certified: true,
      }),
    ).toMatchObject({
      certified: true,
      has_personal_relationships: false,
      personal_relationships: [],
      has_other_conflicts: false,
      other_conflicts_description: '',
    });
  });

  it('files a general disclosure without a call', () => {
    const body = disclosureBody({
      scope: GENERAL_SCOPE,
      relationship_name: ' Ann Lee ',
      relationship_type: 'co-author',
      relationship_organization: '',
      valid_until: '2027-12-20',
      certified: true,
    });
    expect(body).toMatchObject({
      call: null,
      certified: true,
      has_personal_relationships: true,
      personal_relationships: [
        { name: 'Ann Lee', relationship_type: 'co-author' },
      ],
      has_other_conflicts: false,
      valid_until: '2027-12-20',
    });
    expect(body.certification_statement).toBeTruthy();
  });

  it('links a call’s disclosure to the call', () => {
    configureApiClient({ apiEndpoint: 'https://api.example.org/' });
    onTestFinished(() => configureApiClient(undefined as never));
    const body = disclosureBody({
      scope: 'call-1',
      other_conflicts_description: 'Shares in X',
      valid_until: '2027-12-20',
      certified: true,
    });
    expect(body.call).toMatch(/\/api\/proposal-protected-calls\/call-1\/$/);
    expect(body).toMatchObject({
      has_personal_relationships: false,
      personal_relationships: [],
      has_other_conflicts: true,
      other_conflicts_description: 'Shares in X',
    });
  });

  it('reads only the relationships that name someone', () => {
    const relationships = declaredRelationships({
      personal_relationships: [
        { name: 'Ann Lee', relationship_type: 'co-author', organization: 'UT' },
        { relationship_type: 'nameless' },
        null,
      ] as any,
    });
    expect(relationships.map(describeRelationship)).toEqual([
      'Ann Lee, co-author, UT',
    ]);
    expect(declaredRelationships({ personal_relationships: {} })).toEqual([]);
  });

  it('is valid for a year by default', () => {
    expect(defaultValidUntil(DateTime.fromISO('2026-12-20'))).toBe(
      '2027-12-20',
    );
  });

  it('reads a disclosure past its date as expired, and one no longer current as withdrawn', () => {
    const today = '2027-01-10';
    expect(
      disclosureState({ is_current: true, valid_until: '2027-01-10' }, today),
    ).toBe('current');
    // The backend keeps is_current on a disclosure that ran out.
    expect(
      disclosureState({ is_current: true, valid_until: '2027-01-09' }, today),
    ).toBe('expired');
    expect(
      disclosureState({ is_current: false, valid_until: '2028-01-01' }, today),
    ).toBe('withdrawn');
  });
});
