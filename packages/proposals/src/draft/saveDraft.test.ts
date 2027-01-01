import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsAttachDocument,
  proposalProposalsSubmitAnswers,
} from 'waldur-js-client';

import { getFieldStates } from '../configuration/projectDetailsFields';

import {
  attachDocuments,
  detailFieldErrors,
  isSavedByDraft,
  submitComplianceAnswers,
  toProjectDetailsBody,
} from './saveDraft';

const file = (name: string) => new File(['x'], name);

describe('toProjectDetailsBody', () => {
  const asked = getFieldStates({ field_contact_emails: 'optional' }, true);
  const hidden = getFieldStates({ field_contact_emails: 'hidden' }, true);

  it('leaves contact emails out where the call hides them', () => {
    const body = toProjectDetailsBody({ contact_emails: 'a@b.c' }, hidden, {
      contact_emails: 'a@b.c',
    });
    expect(body).not.toHaveProperty('contact_emails');
  });

  it('sends an emptied text as empty, where the proposal was read with it', () => {
    const body = toProjectDetailsBody({ name: 'Title' }, asked, {
      name: 'Title',
      project_summary: 'Old',
    });
    expect(body).toMatchObject({ name: 'Title', project_summary: '' });
    expect(body).not.toHaveProperty('description');
  });

  it('sends an emptied field as empty, which clears it', () => {
    const body = toProjectDetailsBody({}, asked, { contact_emails: 'a@b.c' });
    expect(body.contact_emails).toBe('');
  });

  it('leaves them out when the loaded proposal did not carry them', () => {
    expect(toProjectDetailsBody({}, asked, {})).not.toHaveProperty(
      'contact_emails',
    );
  });
});

describe('attachDocuments', () => {
  beforeEach(() => vi.clearAllMocks());

  it('goes on after a refused file and names it', async () => {
    const refusal = { status: 400, file: ['Wrong type.'] };
    vi.mocked(proposalProposalsAttachDocument)
      .mockRejectedValueOnce(refusal)
      .mockResolvedValueOnce({} as any);
    const [bad, good] = [file('bad.exe'), file('good.pdf')];

    expect(await attachDocuments('p1', [bad, good])).toEqual({
      uploaded: [good],
      refused: [{ file: bad, error: refusal }],
    });
  });

  it('fails the save on anything but a refusal', async () => {
    vi.mocked(proposalProposalsAttachDocument).mockRejectedValueOnce({
      status: 500,
    });
    await expect(attachDocuments('p1', [file('a.pdf')])).rejects.toEqual({
      status: 500,
    });
  });
});

describe('submitComplianceAnswers', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends nothing when there is no answer', async () => {
    expect(await submitComplianceAnswers('p1', { name: 'Batteries' })).toEqual(
      {},
    );
    expect(proposalProposalsSubmitAnswers).not.toHaveBeenCalled();
  });

  it('returns a refusal by field instead of throwing it', async () => {
    const error = { status: 400, 0: { non_field_errors: ['Too long.'] } };
    vi.mocked(proposalProposalsSubmitAnswers).mockRejectedValueOnce(error);

    const result = await submitComplianceAnswers('p1', { compliance_q1: 'x' });

    expect(result.complianceError).toBe(error);
    expect(result.complianceFieldErrors).toEqual({
      compliance_q1: ['Too long.'],
    });
  });
});

describe('detailFieldErrors', () => {
  it('names the refused field, and only for a refusal', () => {
    const contact_emails = ['Enter a valid email address.'];
    expect(detailFieldErrors({ status: 400, contact_emails })).toEqual({
      contact_emails: contact_emails[0],
    });
    expect(detailFieldErrors({ status: 500, contact_emails })).toBeUndefined();
  });
});

it('leaves resources and team to their own dialogs', () => {
  expect(isSavedByDraft('name')).toBe(true);
  expect(isSavedByDraft('resources[0]')).toBe(false);
  expect(isSavedByDraft('resources_init')).toBe(false);
  expect(isSavedByDraft('users.a')).toBe(false);
});
