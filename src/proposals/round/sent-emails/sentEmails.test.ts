import { describe, expect, it } from 'vitest';

import { ENV } from '@/core/config';
import {
  audienceLabel,
  mailLabel,
} from '@/proposals/workflow-description/mail/labels';

import { sentEmailsExportUrl, sentEmailTriggerOptions } from './sentEmails';

describe('sentEmailsExportUrl', () => {
  it('asks for the rows the filters leave', () => {
    expect(
      sentEmailsExportUrl('r1', 'xlsx', {
        trigger: ['accepted', 'rejected'],
        status: ['failed'],
        proposal_uuid: 'p1',
      }),
    ).toBe(
      `${ENV.apiEndpoint}api/call-rounds/r1/export-sent-emails/?file_format=xlsx&trigger=accepted&trigger=rejected&status=failed&proposal_uuid=p1`,
    );
  });

  it('asks for every row without filters', () => {
    expect(sentEmailsExportUrl('r1', 'csv', {})).toBe(
      `${ENV.apiEndpoint}api/call-rounds/r1/export-sent-emails/?file_format=csv`,
    );
  });
});

describe('sentEmailTriggerOptions', () => {
  it('offers the outcomes first, each once, and never a raw name', () => {
    const options = sentEmailTriggerOptions();
    expect(options.slice(0, 2)).toEqual([
      { value: 'accepted', label: 'Proposal accepted' },
      { value: 'rejected', label: 'Proposal rejected' },
    ]);
    const values = options.map((option) => option.value);
    expect(new Set(values).size).toBe(values.length);
    expect(values).not.toContain('draft');
    options.forEach((option) => expect(option.label).not.toContain('_'));
  });

  it('offers a request for changes that lapsed', () => {
    expect(sentEmailTriggerOptions()).toContainEqual({
      value: 'changes_lapsed',
      label: 'Changes not submitted in time',
    });
  });

  it('says that a submission finds the mail to both sides', () => {
    expect(
      sentEmailTriggerOptions().find(({ value }) => value === 'submitted')
        .label,
    ).toBe('Proposal submitted (to applicants and call managers)');
  });
});

describe('mailLabel', () => {
  it.each([
    [
      { template: 'proposal_state_changed', trigger: 'accepted' },
      'Proposal accepted',
    ],
    [
      { template: 'new_proposal_submitted', trigger: 'submitted' },
      'New proposal submitted',
    ],
    [
      { template: 'workflow_step_event', trigger: 'step_started' },
      'Step started',
    ],
    [
      { template: 'workflow_step_event', trigger: 'changes_lapsed' },
      'Changes not submitted in time',
    ],
    [{ template: 'some_new_mail', trigger: '' }, 'Some new mail'],
  ])('names %o', (mail, label) => {
    expect(mailLabel(mail)).toBe(label);
  });
});

describe('audienceLabel', () => {
  it('tells the evaluator roles apart', () => {
    expect(audienceLabel('proposal_role:rapporteur')).toBe(
      'Evaluator role holders (rapporteur)',
    );
    expect(audienceLabel('proposal_role_lead:external_expert')).toBe(
      'Evaluator role lead (external expert)',
    );
    expect(audienceLabel('call_managers')).toBe('Call managers');
    expect(audienceLabel('contributor')).toBe('Contributor');
  });
});
