import { renderHookWithProviders } from '@/test/harness';
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Proposal } from 'waldur-js-client';

import { getComplianceParts } from '../applicationForm/complianceCards';

import { createProposalSteps, ProposalStepsCall } from './proposalSteps';
import { useProposalDraft } from './useProposalDraft';
import { useProposalDraftSections } from './useProposalDraftSections';

const Empty = () => null;
const components = {
  general: Empty,
  project: Empty,
  compliance: Empty,
  resources: Empty,
  team: Empty,
};
const createSteps = (
  call: ProposalStepsCall,
  options: { complianceRequired: boolean },
) =>
  createProposalSteps(call, {
    ...options,
    components,
    scienceDomainsEnabled: false,
  });

const question = (uuid: string, extra = {}) => ({
  uuid,
  question_type: 'text_input',
  description: uuid,
  required: true,
  order: 1,
  ...extra,
});

const setup = ({
  proposal = { uuid: 'p1', state: 'draft' },
  questions = [] as any[],
  changeRequests = [] as any[],
  resourceRows = [] as any[] | null,
  call = {} as ProposalStepsCall,
} = {}) =>
  renderHookWithProviders(() =>
    useProposalDraftSections({
      proposal: proposal as unknown as Proposal,
      call,
      draft: {
        checklistData: { questions, checklist: { name: 'Form' } },
        complianceParts: getComplianceParts(questions),
        changeRequests,
        changesRequested: changeRequests.length > 0,
      } as unknown as ReturnType<typeof useProposalDraft>,
      resourceRows: resourceRows ?? undefined,
      createSteps,
      cardComponent: Empty,
    }),
  );

const ids = (sections: ReturnType<typeof setup>, values = {}) =>
  sections.result.current.getPageSteps(values).map((step) => step.id);

const isCompleted = (
  sections: ReturnType<typeof setup>,
  id: string,
  values = {},
) => {
  const { getPageSteps, isStepCompleted } = sections.result.current;
  const step = getPageSteps(values).find((item) => item.id === id)!;
  return isStepCompleted(step, values);
};

// jsdom refuses to change its address here, so the page's is stood in for.
const visit = (search: string) => {
  const page = { href: `http://localhost/${search}`, search };
  vi.stubGlobal('location', page);
  vi.spyOn(window.history, 'replaceState').mockImplementation((_, __, url) => {
    page.href = String(url);
    page.search = new URL(page.href).search;
  });
};

const panelsInUrl = () =>
  new URLSearchParams(window.location.search).get('panels');

describe('useProposalDraftSections', () => {
  beforeEach(() => visit(''));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows every section of a draft, the application form when it asks anything', () => {
    expect(ids(setup())).toEqual([
      'step-general',
      'step-project',
      'step-resource-requests',
      'step-team',
    ]);
    const withForm = setup({ questions: [question('q1')] });
    expect(ids(withForm)).toContain('step-compliance');
    expect(withForm.result.current.showsCompliance).toBe(true);
  });

  it('shows only what the changes asked for unlock', () => {
    const changeRequests = [{ unlocked_parts: ['field:name', 'team'] }];
    const sections = setup({
      proposal: {
        uuid: 'p1',
        state: 'in_review',
        open_change_requests: changeRequests,
      } as any,
      changeRequests,
      questions: [question('q1')],
    });
    expect(ids(sections)).toEqual([
      'step-general',
      'step-project',
      'step-team',
    ]);
    // The summary is still locked: a gap in it is not the applicant's to fill.
    expect(isCompleted(sections, 'step-project', { name: 'A' })).toBe(true);
    expect(isCompleted(sections, 'step-project', { name: '' })).toBe(false);
  });

  it('completes Project details once its required fields are filled', () => {
    const sections = setup();
    expect(isCompleted(sections, 'step-project', { name: 'A' })).toBe(false);
    expect(
      isCompleted(sections, 'step-project', {
        name: 'A',
        project_summary: 'B',
      }),
    ).toBe(true);
  });

  it('asks for the project length where the call offers lengths', () => {
    const filled = { name: 'A', project_summary: 'B' };
    const call = { allowed_duration_months: [12, 24] };
    const draft = setup({ call });
    expect(isCompleted(draft, 'step-project', filled)).toBe(false);
    expect(
      isCompleted(draft, 'step-project', {
        ...filled,
        requested_duration_months: 12,
      }),
    ).toBe(true);

    // Still locked while other changes are made: not the applicant's to fill.
    const changeRequests = [{ unlocked_parts: ['field:name'] }];
    const changes = setup({
      call,
      changeRequests,
      proposal: {
        uuid: 'p1',
        state: 'in_review',
        open_change_requests: changeRequests,
      } as any,
    });
    expect(isCompleted(changes, 'step-project', filled)).toBe(true);
  });

  it('judges resource requests on every request, not the rows the table shows', () => {
    const requested_offering = {
      offering_type: 'Marketplace.Basic',
      components: [{ type: 'cpu', billing_type: 'limit' }],
    };
    const asking = { requested_offering, limits: { cpu: 4 } };
    const empty = { requested_offering, limits: {} };
    const values = { resources_init: [asking] };
    expect(
      isCompleted(
        setup({ resourceRows: [asking, empty] }),
        'step-resource-requests',
        values,
      ),
    ).toBe(false);
    expect(
      isCompleted(
        setup({ resourceRows: null }),
        'step-resource-requests',
        values,
      ),
    ).toBe(true);
    expect(isCompleted(setup(), 'step-resource-requests', values)).toBe(false);
  });

  it('never reads an application form without required questions as complete', () => {
    const sections = setup({
      questions: [question('q1', { required: false })],
    });
    expect(isCompleted(sections, 'step-compliance')).toBe(false);
  });

  it('keeps the open sections in the URL, Project details open on arrival', () => {
    const { result } = setup();
    expect(result.current.isPanelOpen('step-project')).toBe(true);
    expect(result.current.isPanelOpen('step-team')).toBe(false);
    act(() => result.current.openPanel('step-team'));
    expect(result.current.isPanelOpen('step-team')).toBe(true);
    expect(panelsInUrl()).toBe('step-project,step-team');
    act(() => result.current.togglePanel('step-project', false));
    expect(panelsInUrl()).toBe('step-team');
  });

  it('opens what the URL names, without the sections the page does not have', () => {
    visit('?panels=step-team,step-gone');
    const { result } = setup();
    expect(result.current.isPanelOpen('step-team')).toBe(true);
    expect(result.current.isPanelOpen('step-gone')).toBe(false);
    expect(result.current.isPanelOpen('step-project')).toBe(false);
  });
});
