import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ENV } from '@/core/config';

import {
  asksForDuration,
  getFieldStates,
  getMinimumDocuments,
  getRequiredFields,
  getTrackedFields,
  isFieldRequired,
  isFieldVisible,
  isProposalFieldFilled,
  shouldRenderField,
} from './proposalFields';

const setAccessMode = (mode?: string) => {
  (ENV as any).plugins = {
    ...(ENV as any).plugins,
    WALDUR_CORE: {
      ...(ENV as any).plugins?.WALDUR_CORE,
      SERVICE_ACCESS_MODE: mode,
    },
  };
};

const setScienceDomains = (enabled?: boolean) => {
  (ENV as any).FEATURES = {
    ...(ENV as any).FEATURES,
    project: { ...(ENV as any).FEATURES?.project, science_domain: enabled },
  };
};

describe('proposal field states', () => {
  // A deployment with science domains, so the science domain follows only the
  // call; the cases without them are below.
  beforeEach(() => setScienceDomains(true));
  // Every other case in here wants the call-managed default rather than
  // whatever access mode ran last.
  afterEach(() => {
    setAccessMode(undefined);
    setScienceDomains(undefined);
  });

  it('falls back to the pre-configuration behaviour', () => {
    // Matters for calls created before the feature, and for the moment before
    // the call request resolves: the form must still render.
    const states = getFieldStates(undefined);

    expect(states.project_summary).toBe('required');
    expect(states.description).toBe('optional');
    expect(states.science_fields).toBe('optional');
    expect(states.supporting_documentation).toBe('optional');
    // Copied on the proposal's mail: never asked unless the call asks.
    expect(states.contact_emails).toBe('hidden');
  });

  it('asks for contact emails only where the call does', () => {
    const optional = getFieldStates({ field_contact_emails: 'optional' });
    expect(isFieldVisible(optional, 'contact_emails')).toBe(true);
    expect(getRequiredFields(optional)).not.toContain('contact_emails');
    expect(getTrackedFields(optional)).toContain('contact_emails');

    const required = getFieldStates({ field_contact_emails: 'required' });
    expect(getRequiredFields(required)).toContain('contact_emails');
    expect(getTrackedFields(getFieldStates({}))).not.toContain(
      'contact_emails',
    );
  });

  it('reads what the call configured', () => {
    const states = getFieldStates({
      field_project_summary: 'optional',
      field_description: 'hidden',
    });

    expect(states.project_summary).toBe('optional');
    expect(states.description).toBe('hidden');
    // Unspecified keys keep the default rather than becoming undefined.
    expect(states.science_fields).toBe('optional');
  });

  it('treats a hidden field as neither visible nor required', () => {
    const states = getFieldStates({ field_description: 'hidden' });

    expect(isFieldVisible(states, 'description')).toBe(false);
    expect(isFieldRequired(states, 'description')).toBe(false);
  });

  it('always keeps the name required', () => {
    const states = getFieldStates({
      field_project_summary: 'hidden',
      field_description: 'hidden',
      field_science_fields: 'hidden',
      field_supporting_documentation: 'hidden',
    });

    expect(getRequiredFields(states)).toEqual(['name']);
  });

  it('tracks only the fields the call asks for', () => {
    // A hidden field left in the tracked list would leave the step's
    // "{filled}/{total} fields filled" counter permanently short of its total.
    const states = getFieldStates({
      field_description: 'hidden',
      field_supporting_documentation: 'hidden',
    });

    expect(getTrackedFields(states)).toEqual([
      'name',
      'project_summary',
      'science_fields',
    ]);
  });

  it('counts a stored document as a filled field', () => {
    // After Save as draft the files live on the proposal, not in the form.
    expect(
      isProposalFieldFilled(
        'supporting_documentation',
        {},
        { supporting_documentation: [{ uuid: 'd1' }] },
      ),
    ).toBe(true);
    expect(
      isProposalFieldFilled(
        'supporting_documentation',
        {},
        {
          supporting_documentation: [],
        },
      ),
    ).toBe(false);
    expect(isProposalFieldFilled('supporting_documentation', {})).toBe(false);
  });

  it('counts a file picked but not yet uploaded', () => {
    expect(
      isProposalFieldFilled('supporting_documentation', {
        supporting_documentation: [{ name: 'cv.pdf' }],
      }),
    ).toBe(true);
  });

  it('counts chosen and uploaded documents against the minimum', () => {
    const filled = (uploaded: number, chosen: number) =>
      isProposalFieldFilled(
        'supporting_documentation',
        { supporting_documentation: Array(chosen).fill({ name: 'a.pdf' }) },
        { supporting_documentation: Array(uploaded).fill({ uuid: 'd' }) },
        3,
      );
    expect(filled(2, 0)).toBe(false);
    expect(filled(1, 1)).toBe(false);
    expect(filled(2, 1)).toBe(true);
    expect(filled(3, 0)).toBe(true);
  });

  it('asks for a minimum of documents only while they are required', () => {
    const minimum = (state) =>
      getMinimumDocuments({
        field_supporting_documentation: state,
        minimum_supporting_documents: 3,
      });
    expect(minimum('required')).toBe(3);
    expect(minimum('optional')).toBe(0);
    expect(minimum('hidden')).toBe(0);
    expect(getMinimumDocuments(undefined)).toBe(0);
    expect(
      getMinimumDocuments({ field_supporting_documentation: 'required' }),
    ).toBe(1);
  });

  it('judges the other fields by their form value', () => {
    expect(isProposalFieldFilled('name', { name: 'P' })).toBe(true);
    expect(isProposalFieldFilled('name', { name: '' })).toBe(false);
    expect(isProposalFieldFilled('name', undefined)).toBe(false);
    expect(isProposalFieldFilled('science_fields', {})).toBe(false);
    expect(
      isProposalFieldFilled('science_fields', {
        science_fields: [{ sub_domain: 's1', share: 100 }],
      }),
    ).toBe(true);
    // A row added but left without a sub-domain.
    expect(
      isProposalFieldFilled('science_fields', {
        science_fields: [{ sub_domain: null, share: 100 }],
      }),
    ).toBe(false);
  });

  it('never asks for the project duration, in any access mode', () => {
    // Allocation derives the length from the subscriptions requested and the
    // call's fixed duration; a field listed here would leave the step short of
    // a total the applicant cannot fill.
    for (const mode of ['both', 'calls', 'marketplace', undefined]) {
      setAccessMode(mode);
      const states = getFieldStates(undefined);

      expect(getTrackedFields(states)).not.toContain('duration_in_days');
      expect(getRequiredFields(states)).toEqual(['name', 'project_summary']);
    }
  });

  it('asks for the duration where the call offers a list of lengths', () => {
    const states = getFieldStates(undefined);

    expect(asksForDuration({ allowed_duration_months: [3, 6] })).toBe(true);
    expect(asksForDuration({ allowed_duration_months: [] })).toBe(false);
    expect(asksForDuration(undefined)).toBe(false);
    expect(getTrackedFields(states, true)).toContain(
      'requested_duration_months',
    );
    expect(getRequiredFields(states, true)).toEqual([
      'name',
      'project_summary',
      'requested_duration_months',
    ]);
  });

  it('promotes a configured field into the required set', () => {
    // project_summary is required by default, so it stays alongside.
    const states = getFieldStates({ field_science_fields: 'required' });

    expect(getRequiredFields(states)).toEqual([
      'name',
      'project_summary',
      'science_fields',
    ]);
  });
});

// waldur/waldur-homeport#131 on GitHub: a call requiring a science domain on a
// deployment without the project feature counted a field it never showed.
describe('science domain without the project.science_domain feature', () => {
  it('asks for one the call requires', () => {
    const states = getFieldStates({ field_science_fields: 'required' }, false);

    expect(isFieldVisible(states, 'science_fields')).toBe(true);
    expect(getRequiredFields(states)).toContain('science_fields');
  });

  it('neither shows nor counts one the call merely offers', () => {
    // Optional is the default, so this is every call that never set it.
    const states = getFieldStates(undefined, false);

    expect(isFieldVisible(states, 'science_fields')).toBe(false);
    expect(getTrackedFields(states)).not.toContain('science_fields');
  });

  it('keeps one the call hides hidden', () => {
    const states = getFieldStates({ field_science_fields: 'hidden' }, false);

    expect(isFieldVisible(states, 'science_fields')).toBe(false);
  });
});

describe('shouldRenderField', () => {
  it('renders a field the call asks for, even when empty', () => {
    const states = getFieldStates({ field_description: 'optional' });

    expect(shouldRenderField(states, 'description', '')).toBe(true);
  });

  it('skips a hidden field the proposal never filled in', () => {
    const states = getFieldStates({ field_description: 'hidden' });

    expect(shouldRenderField(states, 'description', '')).toBe(false);
    expect(shouldRenderField(states, 'description', null)).toBe(false);
  });

  it('keeps a hidden field that an older proposal already answered', () => {
    // The call dropped the question after this proposal was written; reviewers
    // still need to see what was submitted.
    const states = getFieldStates({ field_description: 'hidden' });

    expect(shouldRenderField(states, 'description', 'Legacy answer')).toBe(
      true,
    );
  });

  it('treats an empty list as no value', () => {
    const states = getFieldStates({ field_supporting_documentation: 'hidden' });

    expect(shouldRenderField(states, 'supporting_documentation', [])).toBe(
      false,
    );
    expect(
      shouldRenderField(states, 'supporting_documentation', [{ uuid: 'x' }]),
    ).toBe(true);
  });
});
