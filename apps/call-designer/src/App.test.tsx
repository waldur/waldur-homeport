import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';
import {
  callManagingOrganisationsList,
  checklistsAdminCreate,
  checklistsAdminDuplicate,
  checklistsAdminList,
  checklistsAdminQuestionDependenciesList,
  checklistsAdminQuestionsCreate,
  checklistsAdminQuestionsPartialUpdate,
  checklistsAdminQuestionsRetrieve,
  checklistsAdminQuestionsDestroy,
  checklistsAdminQuestionsList,
  checklistsAdminReorder,
  checklistsAdminRetrieve,
  configurationRetrieve,
  externalLinksList,
  proposalProtectedCallsAvailableComplianceChecklistsList,
  proposalProtectedCallsList,
  proposalProtectedCallsPartialUpdate,
  proposalProtectedCallsProposalRolesList,
  proposalProtectedCallsRetrieve,
  proposalProtectedCallsStartApplicationForm,
  proposalProtectedCallsStepChecklistsList,
  proposalProtectedCallsWorkflowCheckRetrieve,
  proposalProtectedCallsWorkflowDiffRetrieve,
  proposalProtectedCallsWorkflowStepsList,
  proposalProtectedCallsWorkflowStepsStartForm,
  rolesList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { createTablesStore } from 'waldur-table';
import { useModal } from 'waldur-ui';

import { App } from './App';
import {
  callTemplateHref,
  checksHref,
  evaluatorRolesHref,
  formHref,
  projectDetailsHref,
  replace,
  stepFormHref,
  stepsHref,
  templateHref,
  templatesHref,
  workflowStepsHref,
} from './router';
import { hasUnsavedChanges } from './unsavedChanges';

const page = (data: unknown[]) =>
  ({
    data,
    response: { headers: new Headers({ 'x-result-count': `${data.length}` }) },
  }) as any;

const call = (uuid: string, name: string, form?: string) => ({
  uuid,
  name,
  manager_uuid: 'organizer-1',
  customer_uuid: 'customer-1',
  compliance_checklist: form ?? null,
  compliance_checklist_name: form ? `Form of ${name}` : undefined,
});

const CALLS = [
  call('autumn', 'Autumn call', 'form-1'),
  call('reviewed', 'Call I review', 'form-1'),
  call('spring', 'Spring call'),
];

const question = (
  uuid: string,
  question_type: string,
  description: string,
  order: number,
  extra: object = {},
) => ({
  uuid,
  url: `/questions/${uuid}/`,
  question_type,
  description,
  order,
  required: false,
  parent: null,
  section: null,
  question_options: [],
  ...extra,
});

// Stored out of order: the outline follows the question order.
const QUESTIONS = [
  question('ethics', 'boolean', 'Any ethics issues?', 6),
  question('science', 'section', 'Your science', 1),
  question('aims', 'text_input', 'Describe your aims', 2, {
    required: true,
    section: 'science',
  }),
  question('papers', 'repeating_group', 'Publications', 3, {
    section: 'science',
  }),
  question('paper-title', 'text_input', 'Title of publication', 4, {
    parent: 'papers',
  }),
  question('remarks', 'title', 'Final remarks', 5),
];

const step = (
  uuid: string,
  name: string,
  order: number,
  checklist: string | null = null,
  extra: object = {},
) => ({
  uuid,
  key: uuid,
  name,
  order,
  is_enabled: true,
  checklist,
  checklist_name: checklist ? `Form ${checklist}` : null,
  checklist_required: true,
  ...extra,
});

// Stored out of order: the list follows the workflow order.
const STEPS = [
  step('decision', 'Allocation decision', 4),
  step('admin', 'Administrative check', 1),
  step('tech', 'Technical assessment', 2, 'step-form'),
  step('report', 'Final report', 5, 'report-form', {
    checklist_required: false,
  }),
  step('panel', 'Panel review', 3, 'step-form', { is_enabled: false }),
];

const managerOf = (...uuids: string[]) =>
  uuids.map((scope_uuid) => ({
    role_name: 'CALL.MANAGER',
    scope_type: 'call',
    scope_uuid,
    expiration_time: null,
  }));

const signIn = (permissions: object[]) =>
  vi.mocked(usersMeRetrieve).mockResolvedValue({
    data: {
      uuid: 'user-1',
      agreement_date: '2026-01-01T00:00:00Z',
      is_staff: false,
      permissions,
      micro_apps: { 'call-designer': true },
    },
  } as any);

// The test setup mocks window.location, which the History API leaves alone.
const setUrl = (url: string) => {
  window.location.href = new URL(url, 'http://localhost/').href;
};

/** The query cache of the last app rendered. */
let queryClient: QueryClient;

const renderAt = (href: string) => {
  replace(href);
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <Provider store={createTablesStore()}>
        <App />
      </Provider>
    </QueryClientProvider>,
  );
};

const renderApp = (callUuid?: string) => renderAt(formHref(callUuid));

/** The text of the outline item open in the settings panel, if any. */
const selectedItem = () =>
  screen.queryByRole('button', { current: true })?.textContent;

/** Coming back to the app's browser tab. */
const returnToTab = () =>
  act(() => {
    window.dispatchEvent(new Event('visibilitychange'));
  });

// The test setup mocks the modal actions: confirm() resolves unless told.
const confirm = () => vi.mocked(useModal().confirm);

const callInUrl = () => new URLSearchParams(window.location.search).get('call');

describe('Call designer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window.history, 'pushState').mockImplementation((_s, _t, url) =>
      setUrl(String(url)),
    );
    vi.spyOn(window.history, 'replaceState').mockImplementation((_s, _t, url) =>
      setUrl(String(url)),
    );
    signIn([
      ...managerOf('autumn', 'spring'),
      { ...managerOf('reviewed')[0], role_name: 'CALL.REVIEWER' },
    ]);
    vi.mocked(rolesList).mockResolvedValue(
      page([
        { name: 'CALL.MANAGER', permissions: ['CALL.UPDATE'] },
        { name: 'CALL.REVIEWER', permissions: ['CALL.LIST'] },
      ]),
    );
    vi.mocked(externalLinksList).mockResolvedValue(page([]));
    vi.mocked(callManagingOrganisationsList).mockResolvedValue(page([]));
    vi.mocked(proposalProtectedCallsList).mockResolvedValue(page(CALLS));
    vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
      data: { has_proposals: false },
    } as any);
    vi.mocked(checklistsAdminRetrieve).mockImplementation(
      ({ path }) =>
        Promise.resolve({
          data: {
            uuid: path.uuid,
            url: `/checklists/${path.uuid}/`,
            name: 'Form of Autumn call',
            checklist_type: 'proposal_compliance',
          },
        }) as any,
    );
    vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(page(QUESTIONS));
    vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
      data: STEPS,
    } as any);
    vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mockResolvedValue({
      data: { findings: [], summary: { error: 0, warning: 0, info: 0 } },
    } as any);
    vi.mocked(checklistsAdminQuestionDependenciesList).mockImplementation(
      ({ query }) =>
        Promise.resolve(
          page(
            // The ethics question is shown only under a condition.
            query?.question_uuid && query.question_uuid !== 'ethics'
              ? []
              : [
                  {
                    uuid: 'condition-1',
                    question: '/questions/ethics/',
                    depends_on_question: '/questions/aims/',
                    operator: 'not_empty',
                  },
                ],
          ),
        ) as any,
    );
  });

  afterEach(() => {
    setUrl('/');
    vi.restoreAllMocks();
  });

  it('opens the first call, puts it in the URL and shows its form', async () => {
    renderApp();
    expect(await screen.findByText('Form of Autumn call')).toBeTruthy();
    expect(await screen.findByText('Describe your aims')).toBeTruthy();
    expect(callInUrl()).toBe('autumn');
  });

  it('asks for the calls in every state, archived ones included', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    const { query } = vi.mocked(proposalProtectedCallsList).mock.calls[0][0];
    expect(query.state).toBeUndefined();
    expect(query.field).toContain('state');
  });

  it('opens the call named in the URL, and says when it has no form', async () => {
    renderApp('spring');
    expect(await screen.findByText('This call has no form')).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: 'New form' }),
    ).toBeTruthy();
    expect(callInUrl()).toBe('spring');
  });

  it('opens a call whose uuid is written with dashes or capitals', async () => {
    renderApp('SPR-ING');
    expect(await screen.findByText('This call has no form')).toBeTruthy();
  });

  it('offers no new form once the call has proposals', async () => {
    vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
      data: { has_proposals: true },
    } as any);
    renderApp('spring');
    expect(await screen.findByText(/can no longer be chosen/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New form' })).toBeNull();
  });

  it('offers no new form while it cannot tell whether one is locked', async () => {
    vi.mocked(proposalProtectedCallsRetrieve).mockRejectedValueOnce(
      new Error('502'),
    );
    renderApp('spring');
    expect(await screen.findByText(/could not be checked/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New form' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('button', { name: 'New form' }),
    ).toBeTruthy();
  });

  it('lists only the calls the user may update, and switches between them', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    await userEvent.click(screen.getByRole('button', { name: /Autumn call/ }));
    expect(
      (await screen.findAllByRole('menuitemradio')).map(
        (item) => item.textContent,
      ),
    ).toEqual(['Autumn call', 'Spring call']);

    await userEvent.click(
      screen.getByRole('menuitemradio', { name: 'Spring call' }),
    );
    expect(await screen.findByText('This call has no form')).toBeTruthy();
    expect(callInUrl()).toBe('spring');

    // A history entry of its own, so Back returns to the previous call.
    expect(window.history.pushState).toHaveBeenCalledTimes(1);
  });

  it('tells calls with the same name apart', async () => {
    const annual = (uuid: string, organization: string) => ({
      ...call(uuid, 'Annual call'),
      slug: `annual-${uuid}`,
      customer_uuid: organization,
      customer_name: organization,
    });
    signIn(managerOf('1', '2', '3', 'spring'));
    vi.mocked(proposalProtectedCallsList).mockResolvedValue(
      page([
        annual('1', 'Council A'),
        annual('2', 'Council B'),
        annual('3', 'Council B'),
        call('spring', 'Spring call'),
      ]),
    );
    renderApp();
    await userEvent.click(
      await screen.findByRole('button', { name: /Council A/ }),
    );
    expect(
      screen.getAllByRole('menuitemradio').map((item) => item.textContent),
    ).toEqual([
      'Annual call (Council A)',
      'Annual call (Council B, annual-2)',
      'Annual call (Council B, annual-3)',
      'Spring call',
    ]);
  });

  it('adds no history entry for the page that is already open', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    await userEvent.click(
      screen.getByRole('button', { name: 'Application form' }),
    );
    await userEvent.click(screen.getByRole('button', { name: /Autumn call/ }));
    await userEvent.click(
      screen.getByRole('menuitemradio', { name: 'Autumn call' }),
    );
    expect(window.history.pushState).not.toHaveBeenCalled();
    expect(callInUrl()).toBe('autumn');
  });

  it('never swaps a call the user cannot edit for another one', async () => {
    renderApp('reviewed');
    expect(await screen.findByText('You cannot edit this call')).toBeTruthy();
    expect(callInUrl()).toBe('reviewed');
    expect(screen.getByRole('button', { name: /Choose a call/ })).toBeTruthy();
  });

  it('links back to the open call in the portal', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    const back = () => screen.getByRole('link', { name: 'Back to call' });
    expect(back().getAttribute('href')).toContain('/call/autumn/manage/');

    await userEvent.click(screen.getByRole('button', { name: /Autumn call/ }));
    await userEvent.click(
      screen.getByRole('menuitemradio', { name: 'Spring call' }),
    );
    await screen.findByText('This call has no form');
    expect(back().getAttribute('href')).toContain('/call/spring/manage/');
  });

  it('labels the call picker and shows the page in the top bar trail', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    expect(
      screen.getByRole('button', { name: /Autumn call/ }).textContent,
    ).toMatch(/Call\s*Autumn call/);
    const app = screen.getByRole('link', { name: 'Call designer' });
    expect(app.getAttribute('href')).toContain('call=autumn');

    await userEvent.click(screen.getByRole('button', { name: /^Steps$/ }));
    await waitFor(() =>
      expect(
        screen.getByRole('navigation', { name: /breadcrumb/i }).textContent,
      ).toMatch(/Call designer.*Steps/),
    );
  });

  it('offers no way back to a call the user cannot edit', async () => {
    renderApp('reviewed');
    await screen.findByText('You cannot edit this call');
    expect(screen.queryByRole('link', { name: 'Back to call' })).toBeNull();
  });

  it('explains itself to a user without calls to edit', async () => {
    signIn([]);
    renderApp();
    expect(await screen.findByText('You have no calls to edit')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Choose a call/ })).toBeNull();
  });

  it('says so when the calls cannot be loaded', async () => {
    vi.mocked(proposalProtectedCallsList).mockRejectedValue(new Error('500'));
    renderApp();
    expect(await screen.findByText('Could not load your calls')).toBeTruthy();
  });

  it('shows on returning to the tab what changed in the portal', async () => {
    renderApp('reviewed');
    await screen.findByText('You cannot edit this call');

    signIn(managerOf('reviewed'));
    returnToTab();
    expect(await screen.findByText('Describe your aims')).toBeTruthy();

    vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(
      page([...QUESTIONS, question('budget', 'number', 'Total budget', 7)]),
    );
    returnToTab();
    expect(await screen.findByText('Total budget')).toBeTruthy();
  });

  it('keeps the loaded page when a refresh on returning to the tab fails', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    vi.mocked(proposalProtectedCallsList).mockRejectedValue(new Error('502'));
    returnToTab();
    await waitFor(() =>
      expect(proposalProtectedCallsList).toHaveBeenCalledTimes(2),
    );
    expect(screen.getByText('Form of Autumn call')).toBeTruthy();
    expect(screen.queryByText('Could not load your calls')).toBeNull();
  });

  it('shows the application in the order applicants fill it in', async () => {
    renderApp();
    const outline = await screen.findByRole('list', {
      name: 'Application form outline',
    });
    await within(outline).findByText('Describe your aims');
    expect(outline.textContent).toMatch(
      /^Project details.*Your science.*Describe your aims.*Publications.*Title of publication.*Final remarks.*Any ethics issues\?.*Resource requests.*Project team/,
    );

    const section = screen.getByRole('list', {
      name: 'Questions of Your science',
    });
    expect(section.textContent).toMatch(/Describe your aims.*Publications/);
    expect(
      screen.getByRole('list', { name: 'Columns of Publications' }).textContent,
    ).toContain('Title of publication');
  });

  it('marks required and conditional questions', async () => {
    renderApp();
    const aims = await screen.findByRole('button', {
      name: /^Describe your aims/,
    });
    expect(aims.textContent).toContain('Required');
    expect(aims.textContent).not.toContain('Conditional');
    const ethics = await screen.findByRole('button', {
      name: /^Any ethics issues/,
    });
    await waitFor(() => expect(ethics.textContent).toContain('Conditional'));
    expect(ethics.textContent).toContain('Boolean');
  });

  it('links the built-in parts to their settings, here or in the portal', async () => {
    renderApp();
    await screen.findByText('Describe your aims');
    const links = screen
      .getAllByRole('link', { name: 'Settings' })
      .map((link) => link.getAttribute('href'));
    expect(links).toEqual([
      projectDetailsHref('autumn'),
      expect.stringContaining('/call/autumn/edit/?tab=offerings'),
    ]);
  });

  it('moves between the rows of the outline with the arrow keys', async () => {
    renderApp();
    const science = await screen.findByRole('button', {
      name: /^Your science/,
    });
    science.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(
      screen
        .getByRole('button', { name: /^Describe your aims/ })
        .matches(':focus'),
    ).toBe(true);
    await userEvent.keyboard('{End}');
    expect(
      screen
        .getByRole('button', { name: /^Any ethics issues/ })
        .matches(':focus'),
    ).toBe(true);
    await userEvent.keyboard('{Enter}');
    expect(
      await screen.findByRole('region', { name: 'Edit question' }),
    ).toBeTruthy();
  });

  describe('moving questions', () => {
    const moveUp = async (description: string, steps: number) => {
      screen.getByRole('button', { name: `Move ${description}` }).focus();
      await userEvent.keyboard(' ');
      for (let index = 0; index < steps; index++) {
        await userEvent.keyboard('{ArrowUp}');
      }
      await userEvent.keyboard(' ');
    };

    const outlineText = () =>
      screen.getByRole('list', { name: 'Application form outline' })
        .textContent;

    it('moves a question with the keyboard and saves the whole form', async () => {
      vi.mocked(checklistsAdminReorder).mockImplementation(
        ({ body }) =>
          Promise.resolve({
            data: body.questions.map(({ uuid, section }, index) => ({
              ...QUESTIONS.find((item) => item.uuid === uuid),
              order: index + 1,
              section,
            })),
          }) as any,
      );
      renderApp();
      await screen.findByText('Describe your aims');
      await moveUp('Any ethics issues?', 1);

      await waitFor(() =>
        expect(checklistsAdminReorder).toHaveBeenCalledTimes(1),
      );
      const request = vi.mocked(checklistsAdminReorder).mock.calls[0][0];
      expect(request.path.uuid).toBe('form-1');
      expect(request.body.questions).toEqual([
        { uuid: 'science', section: null },
        { uuid: 'aims', section: 'science' },
        { uuid: 'papers', section: 'science' },
        { uuid: 'ethics', section: null },
        { uuid: 'remarks', section: null },
      ]);
      await waitFor(() =>
        expect(outlineText()).toMatch(/Any ethics issues\?.*Final remarks/),
      );
    });

    it('moves a question into a section', async () => {
      vi.mocked(checklistsAdminReorder).mockReturnValue(
        new Promise(() => undefined),
      );
      renderApp();
      await screen.findByText('Describe your aims');
      await moveUp('Final remarks', 1);

      await waitFor(() =>
        expect(checklistsAdminReorder).toHaveBeenCalledTimes(1),
      );
      const { questions } = vi.mocked(checklistsAdminReorder).mock.calls[0][0]
        .body;
      expect(questions).toContainEqual({ uuid: 'remarks', section: 'science' });
      // Shown where it was dropped while the move is saved.
      expect(
        screen.getByRole('list', { name: 'Questions of Your science' })
          .textContent,
      ).toContain('Final remarks');
    });

    it('puts the outline back and says why when the move is refused', async () => {
      vi.mocked(checklistsAdminReorder).mockRejectedValue(
        new Error('The question would depend on itself through a section.'),
      );
      renderApp();
      await waitFor(() => expect(outlineText()).toContain('Conditional'));
      const before = outlineText();
      await moveUp('Any ethics issues?', 1);

      await waitFor(() =>
        expect(checklistsAdminReorder).toHaveBeenCalledTimes(1),
      );
      await waitFor(() => expect(outlineText()).toBe(before));
      expect(useNotify().showErrorResponse).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'The question would depend on itself through a section.',
        }),
        'Unable to move the question.',
      );
      expect(screen.getByTestId('move-announcement').textContent).toBe(
        'Any ethics issues? was not moved. It is back in its place.',
      );
    });

    it('cancels a keyboard move with Escape, saving nothing', async () => {
      renderApp();
      await waitFor(() => expect(outlineText()).toContain('Conditional'));
      const before = outlineText();
      const handle = screen.getByRole('button', { name: 'Move Final remarks' });
      handle.focus();
      await userEvent.keyboard(' ');
      expect(screen.getByTestId('move-announcement').textContent).toMatch(
        /^Picked up Final remarks\. Final remarks is at position 2 of 3 in the form\./,
      );
      await userEvent.keyboard('{ArrowUp}');
      expect(screen.getByTestId('move-announcement').textContent).toBe(
        'Final remarks is at position 3 of 3 in section Your science.',
      );
      expect(
        screen
          .getByRole('button', { name: 'Move Final remarks' })
          .matches(':focus'),
      ).toBe(true);
      await userEvent.keyboard('{Escape}');
      expect(screen.getByTestId('move-announcement').textContent).toBe(
        'Moving Final remarks was canceled. It is back in its place.',
      );
      expect(outlineText()).toBe(before);
      expect(checklistsAdminReorder).not.toHaveBeenCalled();
    });

    const storeMoves = () =>
      vi.mocked(checklistsAdminReorder).mockImplementation(
        ({ body }) =>
          Promise.resolve({
            data: body.questions.map(({ uuid, section }, index) => ({
              ...QUESTIONS.find((item) => item.uuid === uuid),
              order: index + 1,
              section,
            })),
          }) as any,
      );

    const editAims = async () => {
      renderApp();
      await userEvent.click(await screen.findByText('Describe your aims'));
      await userEvent.type(
        await screen.findByDisplayValue('Describe your aims'),
        ' in detail',
      );
    };

    it('moves other questions without touching the open one', async () => {
      storeMoves();
      await editAims();

      await moveUp('Any ethics issues?', 1);
      await waitFor(() =>
        expect(checklistsAdminReorder).toHaveBeenCalledTimes(1),
      );
      expect(confirm()).not.toHaveBeenCalled();
      expect(
        screen.getByDisplayValue('Describe your aims in detail'),
      ).toBeTruthy();
    });

    it('asks before moving the open question to another section', async () => {
      storeMoves();
      await editAims();

      // Kept: nothing is saved and the changes stay.
      confirm().mockRejectedValueOnce(undefined);
      await moveUp('Describe your aims', 1);
      await waitFor(() => expect(confirm()).toHaveBeenCalledTimes(1));
      expect(checklistsAdminReorder).not.toHaveBeenCalled();
      expect(
        screen.getByDisplayValue('Describe your aims in detail'),
      ).toBeTruthy();

      // Discarded: the move is saved and the question opens as stored, out
      // of the section.
      await moveUp('Describe your aims', 1);
      await waitFor(() =>
        expect(checklistsAdminReorder).toHaveBeenCalledTimes(1),
      );
      expect(
        vi
          .mocked(checklistsAdminReorder)
          .mock.calls[0][0].body.questions.find(({ uuid }) => uuid === 'aims'),
      ).toEqual({ uuid: 'aims', section: null });
      expect(
        await screen.findByDisplayValue('Describe your aims'),
      ).toBeTruthy();
    });

    it('keeps the open question’s changes when its move is refused', async () => {
      vi.mocked(checklistsAdminReorder).mockRejectedValue(new Error('Refused'));
      await editAims();
      await moveUp('Describe your aims', 1);
      await waitFor(() =>
        expect(checklistsAdminReorder).toHaveBeenCalledTimes(1),
      );
      await waitFor(() =>
        expect(screen.getByTestId('move-announcement').textContent).toBe(
          'Describe your aims was not moved. It is back in its place.',
        ),
      );
      expect(
        screen.getByDisplayValue('Describe your aims in detail'),
      ).toBeTruthy();
      // Leaving the question still asks first.
      expect(hasUnsavedChanges()).toBe(true);
    });

    it('keeps a move when a reload started before it comes back', async () => {
      storeMoves();
      renderApp();
      await screen.findByText('Describe your aims');
      const loads = vi.mocked(checklistsAdminQuestionsList).mock.calls.length;
      let reload: (value: unknown) => void;
      vi.mocked(checklistsAdminQuestionsList).mockReturnValueOnce(
        new Promise((resolve) => {
          reload = resolve;
        }) as any,
      );
      returnToTab();
      await waitFor(() =>
        expect(checklistsAdminQuestionsList).toHaveBeenCalledTimes(loads + 1),
      );

      await moveUp('Any ethics issues?', 1);
      await waitFor(() =>
        expect(checklistsAdminReorder).toHaveBeenCalledTimes(1),
      );
      await waitFor(() =>
        expect(outlineText()).toMatch(/Any ethics issues\?.*Final remarks/),
      );
      // The reload read the form before the move.
      await act(() => reload(page(QUESTIONS)));
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      expect(outlineText()).toMatch(/Any ethics issues\?.*Final remarks/);
    });

    it('waits for a move to be saved before the next', async () => {
      let settle: (value: unknown) => void;
      vi.mocked(checklistsAdminReorder).mockReturnValueOnce(
        new Promise((resolve) => {
          settle = resolve;
        }) as any,
      );
      renderApp();
      await screen.findByText('Describe your aims');
      await moveUp('Any ethics issues?', 1);
      await waitFor(() =>
        expect(checklistsAdminReorder).toHaveBeenCalledTimes(1),
      );

      const handle = () =>
        screen.getByRole('button', { name: 'Move Final remarks' });
      expect(handle().getAttribute('aria-disabled')).toBe('true');
      handle().focus();
      await userEvent.keyboard(' ');
      expect(handle().getAttribute('aria-pressed')).toBe('false');

      const { body } = vi.mocked(checklistsAdminReorder).mock.calls[0][0];
      await act(() =>
        settle({
          data: body.questions.map(({ uuid, section }, index) => ({
            ...QUESTIONS.find((item) => item.uuid === uuid),
            order: index + 1,
            section,
          })),
        }),
      );
      await waitFor(() =>
        expect(handle().getAttribute('aria-disabled')).toBe('false'),
      );
      handle().focus();
      await userEvent.keyboard(' ');
      expect(handle().getAttribute('aria-pressed')).toBe('true');
    });

    it('ends a keyboard move when someone else adds a question meanwhile', async () => {
      renderApp();
      await screen.findByText('Describe your aims');
      screen.getByRole('button', { name: 'Move Final remarks' }).focus();
      await userEvent.keyboard(' ');
      await userEvent.keyboard('{ArrowUp}');

      vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(
        page([...QUESTIONS, question('budget', 'number', 'Total budget', 7)]),
      );
      returnToTab();
      expect(await screen.findByText('Total budget')).toBeTruthy();
      expect(screen.getByTestId('move-announcement').textContent).toBe(
        'Moving Final remarks was canceled. It is back in its place.',
      );
      expect(
        screen
          .getByRole('button', { name: 'Move Final remarks' })
          .getAttribute('aria-pressed'),
      ).toBe('false');
      expect(checklistsAdminReorder).not.toHaveBeenCalled();
    });

    it('offers no move for a repeating group’s columns', async () => {
      renderApp();
      await screen.findByText('Title of publication');
      expect(
        screen.queryByRole('button', { name: 'Move Title of publication' }),
      ).toBeNull();
      expect(
        screen.getByRole('button', { name: 'Move Publications' }),
      ).toBeTruthy();
    });
  });

  it('opens the selected question in the settings panel', async () => {
    renderApp();
    await userEvent.click(await screen.findByText('Describe your aims'));
    const panel = await screen.findByRole('region', { name: 'Edit question' });
    expect(await screen.findByDisplayValue('Describe your aims')).toBeTruthy();
    expect(panel).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('region', { name: 'Edit question' })).toBeNull();
    expect(screen.getByText('Nothing selected')).toBeTruthy();
  });

  it('asks before closing a question with unsaved changes', async () => {
    renderApp();
    await userEvent.click(await screen.findByText('Describe your aims'));
    await userEvent.type(
      await screen.findByDisplayValue('Describe your aims'),
      ' in detail',
    );

    confirm().mockRejectedValueOnce(undefined);
    await userEvent.click(screen.getByText('Final remarks'));
    expect(confirm()).toHaveBeenCalledWith(
      'Discard your changes?',
      expect.anything(),
      expect.objectContaining({ positiveButton: 'Discard changes' }),
    );
    expect(
      screen.getByDisplayValue('Describe your aims in detail'),
    ).toBeTruthy();

    await userEvent.click(screen.getByText('Final remarks'));
    expect(await screen.findByDisplayValue('Final remarks')).toBeTruthy();
    expect(confirm()).toHaveBeenCalledTimes(2);
  });

  it('asks before Cancel or Escape drops unsaved changes', async () => {
    renderApp();
    await userEvent.click(await screen.findByText('Describe your aims'));
    const field = await screen.findByDisplayValue('Describe your aims');
    await userEvent.type(field, ' in detail');

    confirm().mockRejectedValueOnce(undefined);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(confirm()).toHaveBeenCalledTimes(1);
    expect(
      screen.getByDisplayValue('Describe your aims in detail'),
    ).toBeTruthy();

    await userEvent.type(field, '{Escape}');
    expect(confirm()).toHaveBeenCalledTimes(2);
    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: 'Edit question' }),
      ).toBeNull(),
    );
  });

  it('closes an unchanged question without asking', async () => {
    renderApp();
    await userEvent.click(await screen.findByText('Describe your aims'));
    await screen.findByDisplayValue('Describe your aims');
    await userEvent.click(screen.getByText('Final remarks'));
    expect(await screen.findByDisplayValue('Final remarks')).toBeTruthy();
    expect(confirm()).not.toHaveBeenCalled();
  });

  it('adds a title to the section that is selected', async () => {
    renderApp();
    await userEvent.click(await screen.findByText('Describe your aims'));
    await screen.findByRole('region', { name: 'Edit question' });
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Title' }),
    );
    expect(
      await screen.findByRole('region', { name: 'Add title' }),
    ).toBeTruthy();

    const added = question('next', 'title', 'Next steps', 7, {
      section: 'science',
    });
    vi.mocked(checklistsAdminQuestionsCreate).mockResolvedValue({
      data: added,
    } as any);
    vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(
      page([...QUESTIONS, added]),
    );
    // As stored once the editor is done: what the panel opens.
    vi.mocked(checklistsAdminQuestionsRetrieve).mockResolvedValue({
      data: { ...added, description: 'Next steps, as stored' },
    } as any);
    await userEvent.type(
      screen.getByRole('textbox', { name: /Title/ }),
      'Next steps',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(checklistsAdminQuestionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          question_type: 'title',
          description: 'Next steps',
        }),
      }),
    );
    // The new title opens, in its place in the outline.
    expect(
      await screen.findByRole('region', { name: 'Edit title' }),
    ).toBeTruthy();
    expect(screen.getByDisplayValue('Next steps, as stored')).toBeTruthy();
    expect(checklistsAdminQuestionsRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'next' },
    });
    expect(
      screen
        .getByRole('button', { name: /^Next steps/ })
        .getAttribute('aria-current'),
    ).toBe('true');

    // A later save of another question closes the panel, as usual.
    vi.mocked(checklistsAdminQuestionsPartialUpdate).mockResolvedValue({
      data: QUESTIONS[5],
    } as any);
    await userEvent.click(screen.getByText('Final remarks'));
    await userEvent.type(
      await screen.findByDisplayValue('Final remarks'),
      ' and thanks',
    );
    const conditionLoads = vi.mocked(checklistsAdminQuestionDependenciesList)
      .mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Nothing selected')).toBeTruthy();
    // The Conditional badges follow the conditions just saved.
    await waitFor(() =>
      expect(
        vi.mocked(checklistsAdminQuestionDependenciesList).mock.calls.length,
      ).toBeGreaterThan(conditionLoads),
    );
  });

  it('gives each add a fresh editor', async () => {
    renderApp();
    await screen.findByText('Describe your aims');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Title' }),
    );
    await userEvent.type(
      await screen.findByRole('textbox', { name: /Title/ }),
      'Half typed',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Title' }),
    );
    expect(confirm()).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole('region', { name: 'Add title' }),
    ).toBeTruthy();
    expect(screen.queryByDisplayValue('Half typed')).toBeNull();
  });

  it('keeps unsaved changes when the questions are loaded again', async () => {
    renderApp();
    await userEvent.click(await screen.findByText('Describe your aims'));
    await userEvent.type(
      await screen.findByDisplayValue('Describe your aims'),
      ' in detail',
    );
    const loads = vi.mocked(checklistsAdminQuestionsList).mock.calls.length;
    vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(
      page(QUESTIONS.map((item) => ({ ...item }))),
    );
    returnToTab();
    await waitFor(() =>
      expect(
        vi.mocked(checklistsAdminQuestionsList).mock.calls.length,
      ).toBeGreaterThan(loads),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      screen.getByDisplayValue('Describe your aims in detail'),
    ).toBeTruthy();
  });

  it('asks nothing when the open question is chosen again', async () => {
    renderApp();
    await userEvent.click(await screen.findByText('Describe your aims'));
    await userEvent.type(
      await screen.findByDisplayValue('Describe your aims'),
      ' in detail',
    );
    await userEvent.click(
      screen.getByRole('button', { name: /^Describe your aims/ }),
    );
    expect(confirm()).not.toHaveBeenCalled();
    expect(
      screen.getByDisplayValue('Describe your aims in detail'),
    ).toBeTruthy();
    // Its changes still count: leaving it asks.
    confirm().mockRejectedValueOnce(undefined);
    await userEvent.click(screen.getByText('Final remarks'));
    expect(confirm()).toHaveBeenCalledTimes(1);
  });

  it('keeps a question when the deletion is not confirmed', async () => {
    confirm().mockRejectedValueOnce(undefined);
    renderApp();
    await userEvent.click(await screen.findByText('Final remarks'));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Delete' }),
    );
    expect(checklistsAdminQuestionsDestroy).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Edit title' })).toBeTruthy();
  });

  it('deletes a question once confirmed', async () => {
    vi.mocked(checklistsAdminQuestionsDestroy).mockResolvedValue({} as any);
    renderApp();
    await userEvent.click(await screen.findByText('Final remarks'));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Delete' }),
    );
    // Final remarks is a title.
    expect(confirm()).toHaveBeenCalledWith(
      'Delete this title?',
      expect.anything(),
      { forDeletion: true },
    );
    await waitFor(() =>
      expect(checklistsAdminQuestionsDestroy).toHaveBeenCalledWith({
        path: { uuid: 'remarks' },
      }),
    );
    expect(await screen.findByText('Nothing selected')).toBeTruthy();
  });

  it('explains a form the user may not change', async () => {
    vi.mocked(checklistsAdminRetrieve).mockRejectedValue({
      response: { status: 404 },
    });
    renderApp();
    expect(await screen.findByText('This form is shared')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    expect(checklistsAdminQuestionsList).not.toHaveBeenCalled();
  });

  it('explains a shared form the user may only read', async () => {
    vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
      data: {
        uuid: 'shared',
        url: '/checklists/shared/',
        name: 'Shared form',
        checklist_type: 'proposal_compliance',
        can_edit: false,
      },
    } as any);
    renderApp();
    expect(await screen.findByText('This form is shared')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    expect(checklistsAdminQuestionsList).not.toHaveBeenCalled();
  });

  describe('Preview', () => {
    const preview = () => within(screen.getByTestId('preview-panel'));

    /** How many times each SDK call was made, to see that none is made. */
    const sdkCalls = () =>
      Object.fromEntries(
        Object.entries(sdk)
          .filter(([, value]) => vi.isMockFunction(value))
          .map(([name, value]) => [
            name,
            (value as ReturnType<typeof vi.fn>).mock.calls.length,
          ]),
      );

    it('shows the settings or the preview, and opens an added part in its settings', async () => {
      renderApp();
      await screen.findByText('Describe your aims');
      const settings = screen.getByRole('complementary', { name: 'Settings' });
      const previewAside = screen.getByRole('complementary', {
        name: 'Preview',
      });
      expect(settings.className).not.toContain('hidden');
      expect(previewAside.className).toContain('hidden');

      await userEvent.click(screen.getByRole('radio', { name: 'Preview' }));
      expect(settings.className).toContain('hidden');
      expect(previewAside.className).not.toContain('hidden');

      // Choosing another part keeps the preview.
      await userEvent.click(screen.getByText('Final remarks'));
      expect(previewAside.className).not.toContain('hidden');

      await userEvent.click(screen.getByRole('button', { name: 'Add' }));
      await userEvent.click(
        await screen.findByRole('menuitem', { name: 'Title' }),
      );
      await waitFor(() => expect(settings.className).not.toContain('hidden'));
      expect(previewAside.className).toContain('hidden');
    });

    it('asks for a part of the form to preview', async () => {
      renderApp();
      // The form opens on its first part; with the panel closed, none is chosen.
      await waitFor(() => expect(selectedItem()).toContain('Your science'));
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(await preview().findByText('Nothing to preview')).toBeTruthy();
    });

    describe('of the whole application', () => {
      const whole = () => within(screen.getByTestId('whole-preview'));
      const openWhole = async (name = 'Preview the whole application') => {
        await userEvent.click(await screen.findByRole('button', { name }));
        await screen.findByTestId('whole-preview');
      };
      /** The cards' titles, in the order the preview shows them. */
      const textOrder = (...texts: string[]) => {
        const all = screen.getByTestId('whole-preview').textContent;
        return [...texts].sort((a, b) => all.indexOf(a) - all.indexOf(b));
      };

      beforeEach(() => {
        vi.mocked(configurationRetrieve).mockResolvedValue({
          data: { LANGUAGES: [], FEATURES: {} },
        } as any);
        vi.mocked(rolesList).mockResolvedValue(
          page([
            { name: 'CALL.MANAGER', permissions: ['CALL.UPDATE'] },
            { name: 'PROPOSAL.MANAGER', description: 'Lead applicant' },
          ]),
        );
        vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
          data: {
            has_proposals: false,
            proposal_field_config: {
              field_project_summary: 'required',
              field_description: 'hidden',
              field_science_fields: 'optional',
              field_supporting_documentation: 'optional',
              supporting_documentation_types: ['pdf'],
              supporting_documents_max_pdf_pages: 5,
            },
            allowed_duration_months: [6, 12],
            offerings: [
              {
                uuid: 'offering-1',
                offering_name: 'Cluster hours',
                provider_name: 'Centre North',
              },
            ],
            resource_templates: [],
          },
        } as any);
      });

      it('shows the form between the parts every application has', async () => {
        renderApp();
        await screen.findByText('Describe your aims');
        await openWhole();
        expect(await whole().findByText('Cluster hours')).toBeTruthy();
        const parts = [
          'Project details',
          'Your science',
          'Describe your aims',
          'Publications',
          'Final remarks',
          'Resource requests',
          'Project team',
        ].filter((part) => whole().queryByText(part));
        expect(parts).toContain('Your science');
        expect(textOrder(...parts)).toEqual(parts);
        expect(whole().getByText('0/1 required answered')).toBeTruthy();

        // The fields the call asks for; science fields follow the feature.
        expect(whole().getByRole('textbox', { name: 'Name' })).toBeTruthy();
        expect(whole().getByRole('textbox', { name: 'Summary' })).toBeTruthy();
        expect(
          whole().getByText('PDF (max. 25 MB, PDF max. 5 pages)'),
        ).toBeTruthy();
        expect(
          whole().queryByRole('textbox', { name: 'Description' }),
        ).toBeNull();
        expect(whole().queryByText('Science fields')).toBeNull();
        expect(whole().getByText('Project duration')).toBeTruthy();
        expect(whole().getByText('Lead applicant')).toBeTruthy();
      });

      it('shows what an answer elsewhere in the form shows, and saves nothing', async () => {
        renderApp();
        await screen.findByText('Describe your aims');
        await openWhole();
        await whole().findByText('Describe your aims');
        const before = sdkCalls();
        expect(whole().queryByText('Any ethics issues?')).toBeNull();
        expect(whole().getByText('0/4 fields filled')).toBeTruthy();
        const name = () =>
          whole().getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
        await userEvent.type(name(), 'Cold cures');
        expect(whole().getByText('1/4 fields filled')).toBeTruthy();
        await userEvent.type(
          whole().getByRole('textbox', { name: /Describe your aims/ }),
          'Cure colds',
        );
        expect(await whole().findByText('Any ethics issues?')).toBeTruthy();
        expect(whole().getByText('1/1 required answered')).toBeTruthy();

        await userEvent.click(
          within(screen.getByRole('dialog')).getByRole('button', {
            name: 'Reset',
          }),
        );
        await waitFor(() =>
          expect(whole().queryByText('Any ethics issues?')).toBeNull(),
        );
        expect(name().value).toBe('');
        expect(sdkCalls()).toEqual(before);
      });

      it('answers its own fields, not those of the page behind it', async () => {
        vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(
          page([
            ...QUESTIONS,
            question('useful', 'likert', 'Was it useful?', 7),
          ]),
        );
        vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
          data: {
            has_proposals: false,
            proposal_field_config: { field_description: 'optional' },
          },
        } as any);
        renderApp();
        // Open in the settings and the side preview too.
        await userEvent.click(await screen.findByText('Was it useful?'));
        await preview().findByRole('radio', { name: 'Agree' });
        await openWhole();
        await whole().findByText('Was it useful?');

        await userEvent.click(whole().getByText('Agree'));
        const agree = (radio: HTMLElement) =>
          (radio as HTMLInputElement).checked;
        expect(agree(whole().getByRole('radio', { name: 'Agree' }))).toBe(true);
        expect(
          agree(preview().getByRole('radio', { name: 'Agree', hidden: true })),
        ).toBe(false);

        await userEvent.click(whole().getByText('Description'));
        await userEvent.keyboard('Aims');
        expect(
          (
            whole().getByPlaceholderText(
              'Enter a description...',
            ) as HTMLTextAreaElement
          ).value,
        ).toBe('Aims');
      });

      it('says so when the conditions do not load, and loads them again', async () => {
        const conditions = vi.mocked(checklistsAdminQuestionDependenciesList);
        const load = conditions.getMockImplementation()!;
        conditions.mockRejectedValue(new Error('Offline'));
        renderApp();
        // The side preview, too, rather than a form without its conditions.
        await userEvent.click(await screen.findByText('Describe your aims'));
        expect(
          await preview().findByText('Could not load the form'),
        ).toBeTruthy();
        expect(preview().queryByText('Any ethics issues?')).toBeNull();
        await userEvent.click(
          await screen.findByRole('button', {
            name: 'Preview the whole application',
          }),
        );
        const dialog = within(await screen.findByRole('dialog'));
        expect(await dialog.findByText('Could not load the form')).toBeTruthy();
        expect(screen.queryByTestId('whole-preview')).toBeNull();

        conditions.mockImplementation(load);
        await userEvent.click(dialog.getByRole('button', { name: 'Reload' }));
        expect(await whole().findByText('Describe your aims')).toBeTruthy();
        expect(whole().queryByText('Any ethics issues?')).toBeNull();
      });

      it('keeps the answers tried when a question is added', async () => {
        renderApp();
        await openWhole();
        const aims = await whole().findByRole('textbox', {
          name: /Describe your aims/,
        });
        await userEvent.type(aims, 'Cure colds');
        expect(await whole().findByText('Any ethics issues?')).toBeTruthy();

        // The form's questions reload with one more, as after an add.
        vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(
          page([...QUESTIONS, question('budget', 'text_input', 'Budget', 8)]),
        );
        await act(() => queryClient.invalidateQueries());
        expect(await whole().findByText('Budget')).toBeTruthy();
        expect(
          (
            whole().getByRole('textbox', {
              name: /Describe your aims/,
            }) as HTMLTextAreaElement
          ).value,
        ).toBe('Cure colds');
        expect(whole().getByText('Any ethics issues?')).toBeTruthy();
      });

      it('includes unsaved changes, and keeps them once closed', async () => {
        renderApp();
        await userEvent.click(await screen.findByText('Describe your aims'));
        const field = await screen.findByDisplayValue('Describe your aims');
        await userEvent.type(field, ' in detail');
        await openWhole();
        expect(
          await whole().findByText('Describe your aims in detail'),
        ).toBeTruthy();
        await userEvent.click(
          within(screen.getByRole('dialog')).getByRole('button', {
            name: 'Close',
          }),
        );
        await waitFor(() =>
          expect(screen.queryByTestId('whole-preview')).toBeNull(),
        );
        expect(
          screen.getByDisplayValue('Describe your aims in detail'),
        ).toBeTruthy();
        expect(hasUnsavedChanges()).toBe(true);
      });

      it.each([
        ['one', 'single', 'radio', '1 resource'],
        ['any', 'multiple', 'checkbox', '2 resources'],
      ])(
        'lets %s of the call’s templates be chosen',
        async (_, selection, role, chosen) => {
          vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
            data: {
              has_proposals: false,
              offerings: [{ uuid: 'o', offering_name: 'Cluster hours' }],
              resource_templates: [
                { uuid: 't', name: 'Small allocation' },
                { uuid: 'u', name: 'Large allocation' },
              ],
              resource_template_selection_mode: selection,
            },
          } as any);
          renderApp();
          await openWhole();
          expect(await whole().findByText('Small allocation')).toBeTruthy();
          expect(whole().queryByText('Cluster hours')).toBeNull();
          for (const name of ['Small allocation', 'Large allocation']) {
            await userEvent.click(whole().getByRole(role, { name }));
          }
          expect(whole().getByText(chosen)).toBeTruthy();
        },
      );

      it('previews a shared form the user cannot edit', async () => {
        vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
          data: { uuid: 'form-1', name: 'Shared form', can_edit: false },
        } as any);
        renderApp();
        await screen.findByText('This form is shared');
        await openWhole();
        expect(await whole().findByText('Describe your aims')).toBeTruthy();
        expect(whole().queryByText('Any ethics issues?')).toBeNull();
      });

      it('offers no preview of a shared form the user cannot read', async () => {
        vi.mocked(checklistsAdminRetrieve).mockRejectedValue({
          response: { status: 404 },
        });
        renderApp();
        await screen.findByText('This form is shared');
        expect(
          screen.queryByRole('button', { name: /Preview the whole/ }),
        ).toBeNull();
      });

      it('shows a step’s form alone', async () => {
        renderAt(stepFormHref('autumn', 'tech'));
        await screen.findByText('Describe your aims');
        await openWhole('Preview the whole form');
        expect(await whole().findByText('Describe your aims')).toBeTruthy();
        expect(whole().queryByText('Project details')).toBeNull();
        expect(whole().queryByText('Project team')).toBeNull();
      });
    });

    it('shows the questions an answer shows, and Reset hides them again', async () => {
      renderApp();
      await userEvent.click(await screen.findByText('Describe your aims'));
      await waitFor(() =>
        expect(preview().getByText('Describe your aims')).toBeTruthy(),
      );
      // The section the question is in, as applicants see it.
      expect(preview().getByText('Your science')).toBeTruthy();
      expect(preview().queryByText('Any ethics issues?')).toBeNull();

      await userEvent.type(preview().getByRole('textbox'), 'Cure colds');
      expect(await preview().findByText('Any ethics issues?')).toBeTruthy();

      await userEvent.click(preview().getByRole('button', { name: 'Reset' }));
      await waitFor(() =>
        expect(preview().queryByText('Any ethics issues?')).toBeNull(),
      );
      expect((preview().getByRole('textbox') as HTMLInputElement).value).toBe(
        '',
      );
    });

    it('shows what makes a conditional question appear', async () => {
      renderApp();
      await userEvent.click(await screen.findByText('Any ethics issues?'));
      expect(
        await preview().findByText('Hidden for these answers'),
      ).toBeTruthy();
      await waitFor(() =>
        expect(preview().getByText('Describe your aims')).toBeTruthy(),
      );

      await userEvent.type(preview().getByRole('textbox'), 'Cure colds');
      expect(await preview().findByTestId('preview-selected')).toBeTruthy();
      expect(preview().getByText('Any ethics issues?')).toBeTruthy();
      expect(preview().queryByText('Hidden for these answers')).toBeNull();
    });

    it('shows the unsaved changes of the settings panel', async () => {
      renderApp();
      await userEvent.click(await screen.findByText('Describe your aims'));
      await userEvent.type(
        await screen.findByDisplayValue('Describe your aims'),
        ' in detail',
      );
      expect(
        await preview().findByText('Describe your aims in detail'),
      ).toBeTruthy();
    });

    it('drops discarded changes, even while the settings load again', async () => {
      renderApp();
      await userEvent.click(await screen.findByText('Describe your aims'));
      await userEvent.type(
        await screen.findByDisplayValue('Describe your aims'),
        ' in detail',
      );
      expect(
        await preview().findByText('Describe your aims in detail'),
      ).toBeTruthy();

      // Cancel, discarding the change.
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(await screen.findByText('Nothing selected')).toBeTruthy();

      // Back to it once its settings have left the cache: they load again.
      queryClient.removeQueries({ queryKey: ['QuestionDeps', 'aims'] });
      const conditionsOf = vi
        .mocked(checklistsAdminQuestionDependenciesList)
        .getMockImplementation()!;
      vi.mocked(checklistsAdminQuestionDependenciesList).mockImplementation(
        (options) =>
          options.query?.question_uuid === 'aims'
            ? (new Promise(() => undefined) as any)
            : conditionsOf(options),
      );
      await userEvent.click(screen.getByText('Describe your aims'));
      expect(await preview().findByText('Describe your aims')).toBeTruthy();
      expect(preview().queryByText('Describe your aims in detail')).toBeNull();
    });

    it('previews a whole section, its repeating group too', async () => {
      renderApp();
      await userEvent.click(await screen.findByText('Your science'));
      await waitFor(() =>
        expect(preview().getByText('Describe your aims')).toBeTruthy(),
      );
      expect(preview().getByText('Publications')).toBeTruthy();
      expect(preview().getByRole('button', { name: 'Add row' })).toBeTruthy();
    });

    it('sends and saves nothing, a file question included', async () => {
      vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(
        page([
          ...QUESTIONS,
          question('cv', 'file', 'Your CV', 7, {
            allowed_file_types: ['.pdf'],
          }),
        ]),
      );
      renderApp();
      await userEvent.click(await screen.findByText('Your CV'));
      // The settings panel has loaded what it needs.
      expect(await screen.findByDisplayValue('Your CV')).toBeTruthy();
      await waitFor(() => expect(preview().getByText('Your CV')).toBeTruthy());
      await new Promise((resolve) => setTimeout(resolve, 50));
      const before = sdkCalls();

      const input = screen
        .getByTestId('preview-panel')
        // eslint-disable-next-line testing-library/no-node-access
        .querySelector<HTMLInputElement>('input[type="file"]');
      await userEvent.upload(
        input,
        new File(['%PDF-1.4'], 'cv.pdf', { type: 'application/pdf' }),
      );
      expect(await preview().findByText(/cv\.pdf/)).toBeTruthy();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(sdkCalls()).toEqual(before);
    });

    it('sends nothing for answers tried', async () => {
      renderApp();
      await userEvent.click(await screen.findByText('Describe your aims'));
      expect(
        await screen.findByDisplayValue('Describe your aims'),
      ).toBeTruthy();
      await new Promise((resolve) => setTimeout(resolve, 50));
      const before = sdkCalls();

      await userEvent.type(preview().getByRole('textbox'), 'Cure colds{Enter}');
      expect(await preview().findByText('Any ethics issues?')).toBeTruthy();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(sdkCalls()).toEqual(before);
    });
  });

  describe('on a form people have answered', () => {
    const answeredForm = (count: number) =>
      vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
        data: {
          uuid: 'form-1',
          url: '/checklists/form-1/',
          name: 'Form of Autumn call',
          checklist_type: 'proposal_compliance',
          can_edit: true,
          answered_completions_count: count,
        },
      } as any);

    beforeEach(() => {
      answeredForm(3);
      vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(
        page(
          QUESTIONS.map((item) =>
            item.uuid === 'aims' ? { ...item, has_answers: true } : item,
          ),
        ),
      );
    });

    // The editor's inputs, by the field they hold: its type select and its
    // switch carry no accessible name to find them by.
    const field = (panel: HTMLElement, name: string) =>
      // eslint-disable-next-line testing-library/no-node-access
      panel.querySelector<HTMLElement>(`#${name}`);

    const isDisabled = (element: HTMLElement) =>
      element.hasAttribute('disabled') ||
      element.getAttribute('aria-disabled') === 'true';

    it('says how many submissions have answers and marks answered questions', async () => {
      renderApp();
      expect(
        await screen.findByText('3 submissions have answers to this form'),
      ).toBeTruthy();
      const aims = await screen.findByRole('button', {
        name: /^Describe your aims/,
      });
      expect(aims.textContent).toContain('Answered');
      const ethics = screen.getByRole('button', {
        name: /^Any ethics issues/,
      });
      expect(ethics.textContent).not.toContain('Answered');
    });

    it('names a single submission', async () => {
      answeredForm(1);
      renderApp();
      expect(
        await screen.findByText('1 submission has answers to this form'),
      ).toBeTruthy();
    });

    it('keeps the answer type, conditions and the question itself of an answered question', async () => {
      renderApp();
      await userEvent.click(await screen.findByText('Describe your aims'));
      const panel = await screen.findByRole('region', {
        name: 'Edit question',
      });
      expect(
        within(panel).getByText('People have answered this question'),
      ).toBeTruthy();
      expect(isDisabled(field(panel, 'question_type'))).toBe(true);
      expect(isDisabled(screen.getByRole('button', { name: 'Delete' }))).toBe(
        true,
      );
      // The wording can still change.
      expect(
        isDisabled(await screen.findByDisplayValue('Describe your aims')),
      ).toBe(false);

      await userEvent.click(screen.getByRole('tab', { name: 'Visibility' }));
      expect(
        await screen.findByText(
          'People have answered this form, so the conditions of this question cannot change.',
        ),
      ).toBeTruthy();
    });

    it('keeps an optional question optional', async () => {
      renderApp();
      await userEvent.click(await screen.findByText('Any ethics issues?'));
      const panel = await screen.findByRole('region', {
        name: 'Edit question',
      });
      expect(
        within(panel).queryByText('People have answered this question'),
      ).toBeNull();
      expect(
        within(panel).getByText(
          'People have answered this form, so a question cannot become required.',
        ),
      ).toBeTruthy();
      expect(isDisabled(field(panel, 'required'))).toBe(true);
      expect(isDisabled(field(panel, 'question_type'))).toBe(false);
      expect(isDisabled(screen.getByRole('button', { name: 'Delete' }))).toBe(
        false,
      );
    });

    it('keeps answers given while hidden from the applicant hidden', async () => {
      vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
        data: {
          uuid: 'form-1',
          url: '/checklists/form-1/',
          name: 'Form of Autumn call',
          checklist_type: 'workflow_step',
          can_edit: true,
          answered_completions_count: 3,
        },
      } as any);
      vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(
        page(
          QUESTIONS.map((item) =>
            item.uuid === 'science'
              ? { ...item, hidden_from_applicant: true }
              : item.uuid === 'aims'
                ? { ...item, has_answers: true }
                : item.uuid === 'ethics'
                  ? { ...item, hidden_from_applicant: true }
                  : item,
          ),
        ),
      );
      renderApp();

      // A hidden section holding an answered question keeps the setting.
      await userEvent.click(await screen.findByText('Your science'));
      let panel = await screen.findByRole('region', { name: 'Edit section' });
      expect(isDisabled(field(panel, 'hidden_from_applicant'))).toBe(true);
      expect(
        within(panel).getByText(
          'People have answered while the answers were hidden from the applicant, so they stay hidden.',
        ),
      ).toBeTruthy();

      // Its question says the section hides it.
      await userEvent.click(
        screen.getByRole('button', { name: /^Describe your aims/ }),
      );
      panel = await screen.findByRole('region', { name: 'Edit question' });
      expect(
        await within(panel).findByText(
          'Its answers are already hidden from the applicant with its section.',
        ),
      ).toBeTruthy();

      // A hidden question nobody has answered can still be shown.
      await userEvent.click(
        screen.getByRole('button', { name: /^Any ethics issues/ }),
      );
      panel = await screen.findByRole('region', { name: 'Edit question' });
      await within(panel).findByDisplayValue('Any ethics issues?');
      expect(isDisabled(field(panel, 'hidden_from_applicant'))).toBe(false);
    });

    it('leaves staff free to change an answered question, but not to delete it', async () => {
      vi.mocked(usersMeRetrieve).mockResolvedValue({
        data: {
          uuid: 'staff-1',
          is_staff: true,
          permissions: [],
          micro_apps: { 'call-designer': true },
        },
      } as any);
      renderApp();
      await userEvent.click(await screen.findByText('Describe your aims'));
      const panel = await screen.findByRole('region', {
        name: 'Edit question',
      });
      expect(
        screen.queryByText('3 submissions have answers to this form'),
      ).toBeNull();
      expect(
        within(panel).queryByText('People have answered this question'),
      ).toBeNull();
      expect(isDisabled(field(panel, 'question_type'))).toBe(false);
      // The server refuses to delete a question with answers, for staff too.
      expect(isDisabled(screen.getByRole('button', { name: 'Delete' }))).toBe(
        true,
      );
    });

    it('lets staff delete a question of an answered repeating group', async () => {
      vi.mocked(usersMeRetrieve).mockResolvedValue({
        data: {
          uuid: 'staff-1',
          is_staff: true,
          permissions: [],
          micro_apps: { 'call-designer': true },
        },
      } as any);
      // A group's answers are its own; its questions only show them.
      vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(
        page(
          QUESTIONS.map((item) =>
            item.uuid === 'papers' || item.uuid === 'paper-title'
              ? { ...item, has_answers: true }
              : item,
          ),
        ),
      );
      renderApp();
      await userEvent.click(await screen.findByText('Publications'));
      await screen.findByRole('region', { name: 'Edit question' });
      expect(isDisabled(screen.getByRole('button', { name: 'Delete' }))).toBe(
        true,
      );

      await userEvent.click(screen.getByText('Title of publication'));
      await waitFor(() =>
        expect(selectedItem()).toContain('Title of publication'),
      );
      expect(isDisabled(screen.getByRole('button', { name: 'Delete' }))).toBe(
        false,
      );
    });
  });

  describe('Project details fields', () => {
    const FIELDS = {
      uuid: 'autumn',
      state: 'active',
      has_proposals: false,
      proposal_field_config: { supporting_documentation_types: ['pdf'] },
      proposal_field_metadata: [
        {
          field: 'project_summary',
          state: 'optional',
          allowed_states: ['required', 'optional', 'hidden'],
          usage: ['applicant_form'],
          locked_reason: '',
        },
      ],
    };

    beforeEach(() => {
      vi.mocked(proposalProtectedCallsRetrieve).mockImplementation(
        ({ path, query }) =>
          Promise.resolve({
            data: query?.field?.includes('proposal_field_metadata')
              ? { ...FIELDS, uuid: path.uuid }
              : { has_proposals: false },
          }) as any,
      );
    });

    it('opens from the Project details part of the outline', async () => {
      renderApp('autumn');
      await screen.findByText('Describe your aims');
      // The first built-in part is the Project details.
      await userEvent.click(
        screen.getAllByRole('link', { name: 'Settings' })[0],
      );
      expect(
        await screen.findByRole('heading', { name: 'Project details' }),
      ).toBeTruthy();
      expect(window.location.pathname).toContain('/project-details/');
      expect(callInUrl()).toBe('autumn');
    });

    it('shows which fields the call asks for and its formats', async () => {
      renderAt(projectDetailsHref('autumn'));
      expect(await screen.findAllByText('Summary')).toHaveLength(2);
      expect(screen.getByText('Optional')).toBeTruthy();
      expect(screen.getByText('PDF')).toBeTruthy();
      expect(
        screen
          .getByRole('button', { name: 'Project details fields' })
          .getAttribute('data-active'),
      ).toBe('true');
    });

    it('saves a field as the portal does', async () => {
      vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
        data: {},
      } as any);
      renderAt(projectDetailsHref('autumn'));
      await userEvent.click(
        await screen.findByTestId('edit-field_project_summary'),
      );
      const [, dialog] = vi.mocked(useModal().openDialog).mock.lastCall as any;
      await act(() =>
        dialog.resolve.callback({ field_project_summary: 'required' }),
      );
      expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'autumn' },
        body: { proposal_field_config: { field_project_summary: 'required' } },
      });
    });

    it('stays on the page when another call is chosen', async () => {
      renderAt(projectDetailsHref('autumn'));
      await screen.findAllByText('Summary');
      await userEvent.click(
        screen.getByRole('button', { name: /Autumn call/ }),
      );
      await userEvent.click(
        screen.getByRole('menuitemradio', { name: 'Spring call' }),
      );
      await waitFor(() => expect(callInUrl()).toBe('spring'));
      expect(window.location.pathname).toContain('/project-details/');
      expect(
        await screen.findByText(/first part of every application to Spring/),
      ).toBeTruthy();
    });

    it('opens from the sidebar', async () => {
      renderApp('autumn');
      await screen.findByText('Describe your aims');
      await userEvent.click(
        screen.getByRole('button', { name: 'Project details fields' }),
      );
      expect(await screen.findAllByText('Summary')).toHaveLength(2);
      expect(window.history.pushState).toHaveBeenCalledTimes(1);
    });
  });

  it('opens the application form on its first part', async () => {
    renderApp();
    await screen.findByText('Form of Autumn call');
    await waitFor(() => expect(selectedItem()).toContain('Your science'));
  });

  describe('Checks', () => {
    const finding = (
      code: string,
      severity: string,
      message: string,
      extra: object = {},
    ) => ({
      code,
      title: `Title of ${code}`,
      severity,
      step: null,
      step_name: null,
      field: null,
      message,
      because: [],
      form: 'Form of Autumn call',
      form_uuid: 'form-1',
      question: null,
      question_uuid: null,
      ...extra,
    });

    const FINDINGS = [
      finding('form_file_any_type', 'warning', 'Aims accept any file.', {
        question: 'Describe your aims',
        question_uuid: 'aims',
      }),
      finding('form_questions_outside_sections', 'info', 'Outside.', {
        form: 'Form step-form',
        form_uuid: 'step-form',
        question: 'Any ethics issues?',
        question_uuid: 'ethics',
      }),
      finding('form_empty', 'warning', 'Another form is empty.', {
        form: 'Somewhere else',
        form_uuid: 'gone',
      }),
      { ...finding('no_round', 'error', 'No round.'), form: null },
    ];

    beforeEach(() => {
      vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mockResolvedValue({
        data: { findings: FINDINGS },
      } as any);
    });

    it("lists the findings about the call's forms and workflow, errors first", async () => {
      renderAt(checksHref('autumn'));
      const warnings = await screen.findByRole('region', { name: 'Warnings' });
      expect(
        within(warnings)
          .getAllByRole('listitem')
          .map((row) => row.dataset.code),
      ).toEqual(['form_file_any_type', 'form_empty']);
      const notes = screen.getByRole('region', { name: 'Notes' });
      expect(within(notes).getByText('Outside.')).toBeTruthy();
      const errors = screen.getByRole('region', { name: 'Errors' });
      expect(within(errors).getByText('No round.')).toBeTruthy();
      expect(
        vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mock.calls[0][0]
          .path.uuid,
      ).toBe('autumn');
    });

    it('counts the errors and warnings in the menu', async () => {
      renderApp();
      const item = await screen.findByRole('button', { name: /^Checks/ });
      await waitFor(() => expect(item.textContent).toContain('3'));
    });

    it('says so when the call has no mistakes', async () => {
      vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mockResolvedValue({
        data: { findings: [] },
      } as any);
      renderAt(checksHref('autumn'));
      expect(await screen.findByText('No mistakes found')).toBeTruthy();
    });

    it('opens from the menu and stays on it when another call is chosen', async () => {
      renderApp();
      await screen.findByText('Form of Autumn call');
      await userEvent.click(
        await screen.findByRole('button', { name: /^Checks/ }),
      );
      expect(window.location.pathname).toBe('/checks/');
      await screen.findByRole('region', { name: 'Warnings' });
      await userEvent.click(
        screen.getByRole('button', { name: /Autumn call/ }),
      );
      await userEvent.click(
        await screen.findByRole('menuitemradio', { name: 'Spring call' }),
      );
      await waitFor(() => expect(callInUrl()).toBe('spring'));
      expect(window.location.pathname).toBe('/checks/');
    });

    it("opens the application form on the finding's question", async () => {
      renderAt(checksHref('autumn'));
      await userEvent.click(
        await screen.findByRole('link', { name: 'Show Describe your aims' }),
      );
      expect(window.location.pathname).toBe('/');
      await waitFor(() =>
        expect(selectedItem()).toContain('Describe your aims'),
      );
    });

    it("opens the form of the first step that uses it, on the finding's question", async () => {
      renderAt(checksHref('autumn'));
      // The step form's link waits for the call's steps.
      await userEvent.click(
        await screen.findByRole('link', { name: 'Show Any ethics issues?' }),
      );
      expect(window.location.pathname).toBe('/steps/tech/');
      await waitFor(() =>
        expect(selectedItem()).toContain('Any ethics issues?'),
      );
    });

    it('opens the step the finding names, when another uses the form too', async () => {
      vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mockResolvedValue({
        data: {
          findings: [
            finding(
              'form_required_without_required_question',
              'info',
              'Nothing required.',
              { form_uuid: 'step-form', step: 'panel' },
            ),
          ],
        },
      } as any);
      renderAt(checksHref('autumn'));
      await userEvent.click(
        await screen.findByRole('link', { name: 'Show Form of Autumn call' }),
      );
      expect(window.location.pathname).toBe('/steps/panel/');
    });

    it('offers no Show for a form the call no longer uses', async () => {
      renderAt(checksHref('autumn'));
      // The step forms' links, which wait for the steps, are there.
      await screen.findByRole('link', { name: 'Show Any ethics issues?' });
      expect(
        screen.queryByRole('link', { name: /Show Somewhere else/ }),
      ).toBeNull();
    });

    it('reads the checks again once a question is saved', async () => {
      vi.mocked(checklistsAdminQuestionsPartialUpdate).mockResolvedValue({
        data: QUESTIONS[5],
      } as any);
      renderApp();
      await screen.findByText('Final remarks');
      await waitFor(() =>
        expect(proposalProtectedCallsWorkflowCheckRetrieve).toHaveBeenCalled(),
      );
      const checks = vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mock
        .calls.length;
      await userEvent.click(screen.getByText('Final remarks'));
      await userEvent.type(
        await screen.findByDisplayValue('Final remarks'),
        ' and thanks',
      );
      await userEvent.click(
        screen.getByRole('button', { name: 'Save changes' }),
      );
      await waitFor(() =>
        expect(
          vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mock.calls
            .length,
        ).toBeGreaterThan(checks),
      );
    });

    it('reads the questions again for a question added since they were read', async () => {
      const late = question('late', 'text_input', 'Added in another tab', 6);
      vi.mocked(checklistsAdminQuestionsList)
        .mockResolvedValueOnce(page(QUESTIONS) as any)
        .mockResolvedValue(page([...QUESTIONS, late]) as any);
      renderAt(formHref('autumn', 'late'));
      await waitFor(() =>
        expect(selectedItem()).toContain('Added in another tab'),
      );
    });
  });

  describe('Step forms', () => {
    const stepRows = () =>
      within(screen.getByRole('list', { name: 'Workflow steps' }))
        .getAllByRole('listitem')
        .map((row) => row.textContent);

    it('lists every step in workflow order, with its form or "No form"', async () => {
      renderAt(stepsHref('autumn'));
      await screen.findByRole('list', { name: 'Workflow steps' });
      const rows = stepRows();
      expect(
        rows.map((row) => row.match(/^\d(.+?)(Off|Form|No form)/)[1]),
      ).toEqual([
        'Administrative check',
        'Technical assessment',
        'Panel review',
        'Allocation decision',
        'Final report',
      ]);
      expect(rows[0]).toContain('No form');
      expect(rows[1]).toContain('Form step-form');
      expect(rows[1]).toContain('Required to complete the step');
      expect(rows[2]).toContain('Off');
      expect(rows[4]).toContain('Advisory');
      // Every row opens the step's settings, where its form is chosen.
      expect(
        await screen.findAllByRole('button', { name: 'Configure step' }),
      ).toHaveLength(5);
      expect(
        screen.queryByRole('link', { name: /Steps & settings/ }),
      ).toBeNull();
    });

    it('counts the steps with a form in the menu', async () => {
      renderApp();
      const item = await screen.findByRole('button', { name: /Step forms/ });
      await waitFor(() => expect(item.textContent).toContain('3'));
    });

    it('opens a step form from the menu and the list', async () => {
      renderApp();
      await screen.findByText('Form of Autumn call');
      await userEvent.click(
        await screen.findByRole('button', { name: /Step forms/ }),
      );
      expect(window.location.pathname).toBe('/steps/');
      await userEvent.click(
        await screen.findByRole('link', { name: /^Final report/ }),
      );
      expect(window.location.pathname).toBe('/steps/report/');
      const outline = await screen.findByRole('list', { name: 'Form outline' });
      expect(
        await within(outline).findByText('Describe your aims'),
      ).toBeTruthy();
      expect(
        vi.mocked(checklistsAdminRetrieve).mock.calls.at(-1)[0].path.uuid,
      ).toBe('report-form');
      // No built-in parts of the application on a step's form.
      expect(screen.queryByText('Project details')).toBeNull();
      expect(screen.getByText(/It is advisory/)).toBeTruthy();
    });

    it('opens a step without a form from the list', async () => {
      renderAt(stepsHref('autumn'));
      await userEvent.click(
        await screen.findByRole('link', { name: /^Administrative check/ }),
      );
      expect(await screen.findByText('This step has no form')).toBeTruthy();
      expect(window.location.pathname).toBe('/steps/admin/');
    });

    it('opens a step form on its first part, in outline order', async () => {
      renderAt(stepFormHref('autumn', 'tech'));
      await waitFor(() => expect(selectedItem()).toContain('Your science'));
      expect(screen.queryByText('Nothing selected')).toBeNull();
    });

    it('leaves a closed panel closed when the questions reload', async () => {
      renderAt(stepFormHref('autumn', 'tech'));
      await waitFor(() => expect(selectedItem()).toContain('Your science'));
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(await screen.findByText('Nothing selected')).toBeTruthy();

      const loads = vi.mocked(checklistsAdminQuestionsList).mock.calls.length;
      act(() => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      });
      await waitFor(() =>
        expect(
          vi.mocked(checklistsAdminQuestionsList).mock.calls.length,
        ).toBeGreaterThan(loads),
      );
      expect(screen.getByText('Nothing selected')).toBeTruthy();
      expect(selectedItem()).toBeUndefined();
      act(() => focusManager.setFocused(undefined));
    });

    it('opens the form a link names, and edits it in the same panel', async () => {
      renderAt(stepFormHref('autumn', 'tech'));
      await userEvent.click(await screen.findByText('Describe your aims'));
      expect(
        await screen.findByRole('region', { name: 'Edit question' }),
      ).toBeTruthy();
      expect(
        vi.mocked(checklistsAdminQuestionsList).mock.calls.at(-1)[0].query
          .checklist_uuid,
      ).toBe('step-form');
    });

    it('names the other steps that use the same form', async () => {
      renderAt(stepFormHref('autumn', 'tech'));
      expect(
        await screen.findByText('This form is used in more places of the call'),
      ).toBeTruthy();
      expect(
        screen.getByText('A change here also changes it for: Panel review.'),
      ).toBeTruthy();
    });

    it('names the application form when a step uses it too', async () => {
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
        data: [step('tech', 'Technical assessment', 1, 'form-1')],
      } as any);
      renderAt(stepFormHref('autumn', 'tech'));
      expect(
        await screen.findByText(
          'A change here also changes it for: the application form.',
        ),
      ).toBeTruthy();
    });

    it('says nothing of other steps for a form only one step uses', async () => {
      renderAt(stepFormHref('autumn', 'report'));
      await screen.findByText('Describe your aims');
      expect(
        screen.queryByText('This form is used in more places of the call'),
      ).toBeNull();
    });

    it('shows a shared step form read-only and says why', async () => {
      vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
        data: { uuid: 'report-form', can_edit: false },
      } as any);
      renderAt(stepFormHref('autumn', 'report'));
      expect(await screen.findByText('This form is shared')).toBeTruthy();
      expect(screen.getByText(/Form report-form is also used/)).toBeTruthy();
      expect(screen.queryByText('Describe your aims')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    });

    it('explains a step without a form', async () => {
      renderAt(stepFormHref('autumn', 'admin'));
      expect(await screen.findByText('This step has no form')).toBeTruthy();
      // Here and in the header.
      expect(
        await screen.findAllByRole('button', { name: 'Configure step' }),
      ).toHaveLength(2);
      expect(checklistsAdminRetrieve).not.toHaveBeenCalled();
    });

    it('explains a step that is not in the call', async () => {
      renderAt(stepFormHref('autumn', 'gone'));
      expect(
        await screen.findByText('This step is not in the call'),
      ).toBeTruthy();
    });

    it('applies the rules for a form with answers', async () => {
      vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
        data: {
          uuid: 'report-form',
          url: '/checklists/report-form/',
          name: 'Form report-form',
          can_edit: true,
          answered_completions_count: 2,
        },
      } as any);
      renderAt(stepFormHref('autumn', 'report'));
      expect(
        await screen.findByText('2 submissions have answers to this form'),
      ).toBeTruthy();
    });

    it('keeps the step list when switching calls', async () => {
      renderAt(stepsHref('autumn'));
      await screen.findByRole('list', { name: 'Workflow steps' });
      await userEvent.click(
        screen.getByRole('button', { name: /Autumn call/ }),
      );
      await userEvent.click(
        screen.getByRole('menuitemradio', { name: 'Spring call' }),
      );
      expect(window.location.pathname).toBe('/steps/');
      expect(callInUrl()).toBe('spring');
    });
  });

  describe('Unsaved changes when leaving the page', () => {
    /** Opens a question of the open form and changes its text. */
    const editAims = async () => {
      await userEvent.click(await screen.findByText('Describe your aims'));
      await userEvent.type(
        await screen.findByDisplayValue('Describe your aims'),
        ' in detail',
      );
    };

    it('asks before the menu opens another page', async () => {
      renderApp();
      await editAims();

      confirm().mockRejectedValueOnce(undefined);
      await userEvent.click(screen.getByRole('button', { name: /Step forms/ }));
      expect(confirm()).toHaveBeenCalledWith(
        'Discard your changes?',
        expect.anything(),
        expect.anything(),
      );
      expect(window.location.pathname).toBe('/');
      expect(
        screen.getByDisplayValue('Describe your aims in detail'),
      ).toBeTruthy();

      await userEvent.click(screen.getByRole('button', { name: /Step forms/ }));
      await waitFor(() => expect(window.location.pathname).toBe('/steps/'));
      expect(
        await screen.findByRole('list', { name: 'Workflow steps' }),
      ).toBeTruthy();
    });

    it('asks before switching to another call', async () => {
      renderApp();
      await editAims();
      confirm().mockRejectedValueOnce(undefined);
      await userEvent.click(
        screen.getByRole('button', { name: /Autumn call/ }),
      );
      await userEvent.click(
        screen.getByRole('menuitemradio', { name: 'Spring call' }),
      );
      expect(confirm()).toHaveBeenCalledTimes(1);
      expect(callInUrl()).toBe('autumn');
      expect(
        screen.getByDisplayValue('Describe your aims in detail'),
      ).toBeTruthy();
    });

    it('asks before a link leaves a step form', async () => {
      renderAt(stepFormHref('autumn', 'tech'));
      await editAims();
      confirm().mockRejectedValueOnce(undefined);
      const crumb = (
        await screen.findAllByRole('link', { name: 'Step forms' })
      )[0];
      await userEvent.click(crumb);
      expect(confirm()).toHaveBeenCalledTimes(1);
      expect(window.location.pathname).toBe('/steps/tech/');

      await userEvent.click(crumb);
      await waitFor(() => expect(window.location.pathname).toBe('/steps/'));
    });

    it('asks nothing when there is nothing to lose', async () => {
      renderApp();
      await screen.findByText('Describe your aims');
      await userEvent.click(screen.getByRole('button', { name: /Step forms/ }));
      await waitFor(() => expect(window.location.pathname).toBe('/steps/'));
      expect(confirm()).not.toHaveBeenCalled();
    });

    it('keeps the open step form when a reload on returning fails', async () => {
      renderAt(stepFormHref('autumn', 'tech'));
      await editAims();
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockRejectedValue(
        new Error('502'),
      );
      vi.mocked(checklistsAdminRetrieve).mockRejectedValue(new Error('502'));
      vi.mocked(checklistsAdminQuestionsList).mockRejectedValue(
        new Error('502'),
      );
      const reloads = vi.mocked(proposalProtectedCallsWorkflowStepsList).mock
        .calls.length;
      returnToTab();
      await waitFor(() =>
        expect(
          vi.mocked(proposalProtectedCallsWorkflowStepsList).mock.calls.length,
        ).toBeGreaterThan(reloads),
      );
      expect(
        screen.queryByText('Could not load the workflow steps'),
      ).toBeNull();
      expect(screen.queryByText('Could not load the form')).toBeNull();
      expect(
        screen.getByDisplayValue('Describe your aims in detail'),
      ).toBeTruthy();
    });
  });

  describe('starting a form of the call’s own', () => {
    beforeEach(() => {
      vi.mocked(proposalProtectedCallsStartApplicationForm).mockResolvedValue({
        data: {},
      } as any);
      vi.mocked(
        proposalProtectedCallsAvailableComplianceChecklistsList,
      ).mockResolvedValue({
        data: [{ uuid: 'template-1', name: 'Portal form', questions_count: 4 }],
      } as any);
    });

    const openDialog = async (label = 'New form') => {
      await userEvent.click(await screen.findByRole('button', { name: label }));
      return screen.findByRole('dialog');
    };

    it('copies a template, named after it', async () => {
      renderApp('spring');
      const dialog = await openDialog();
      await userEvent.selectOptions(
        await within(dialog).findByRole('combobox'),
        'template-1',
      );
      expect(
        (within(dialog).getByRole('textbox') as HTMLInputElement).value,
      ).toBe('Portal form');
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Create form' }),
      );
      await waitFor(() =>
        expect(proposalProtectedCallsStartApplicationForm).toHaveBeenCalledWith(
          {
            path: { uuid: 'spring' },
            body: {
              source: 'template',
              checklist: 'template-1',
              call: undefined,
              name: 'Portal form',
              replace: false,
              replacing: null,
            },
          },
        ),
      );
      // Nothing to replace: no question asked.
      expect(confirm()).not.toHaveBeenCalled();
      expect(
        vi.mocked(proposalProtectedCallsAvailableComplianceChecklistsList).mock
          .calls[0][0].query,
      ).toEqual({ customer_uuid: 'customer-1', call_uuid: 'spring' });
    });

    it('copies the form of another call the user manages', async () => {
      renderApp('spring');
      const dialog = await openDialog();
      await userEvent.click(
        within(dialog).getByRole('button', { name: /From another call/ }),
      );
      const select = within(dialog).getByRole('combobox');
      // Only calls the user may update, and not this one.
      expect(
        within(select)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['Choose a call', 'Autumn call: Form of Autumn call']);
      await userEvent.selectOptions(select, 'autumn');
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Create form' }),
      );
      await waitFor(() =>
        expect(
          vi.mocked(proposalProtectedCallsStartApplicationForm).mock.calls[0][0]
            .body,
        ).toMatchObject({
          source: 'call',
          call: 'autumn',
          name: 'Form of Autumn call',
        }),
      );
    });

    it('starts a blank form once it has a name', async () => {
      renderApp('spring');
      const dialog = await openDialog();
      await userEvent.click(
        within(dialog).getByRole('button', { name: /Blank form/ }),
      );
      const create = within(dialog).getByRole('button', {
        name: 'Create form',
      });
      await userEvent.click(create);
      expect(proposalProtectedCallsStartApplicationForm).not.toHaveBeenCalled();
      await userEvent.type(within(dialog).getByRole('textbox'), 'Our form');
      await userEvent.click(create);
      await waitFor(() =>
        expect(
          vi.mocked(proposalProtectedCallsStartApplicationForm).mock.calls[0][0]
            .body,
        ).toMatchObject({ source: 'blank', name: 'Our form' }),
      );
    });

    it('asks before replacing an own form, which is deleted', async () => {
      confirm().mockRejectedValueOnce(undefined);
      renderApp();
      const dialog = await openDialog('Replace form');
      await userEvent.click(
        within(dialog).getByRole('button', { name: /Blank form/ }),
      );
      await userEvent.type(within(dialog).getByRole('textbox'), 'New one');
      const create = within(dialog).getByRole('button', {
        name: 'Create form',
      });
      await userEvent.click(create);
      expect(confirm()).toHaveBeenCalledWith(
        'Replace Form of Autumn call?',
        expect.stringContaining('it is deleted'),
        expect.anything(),
      );
      expect(proposalProtectedCallsStartApplicationForm).not.toHaveBeenCalled();

      await userEvent.click(create);
      await waitFor(() =>
        expect(
          vi.mocked(proposalProtectedCallsStartApplicationForm).mock.calls[0][0]
            .body,
        ).toMatchObject({
          source: 'blank',
          replace: true,
          replacing: 'form-1',
        }),
      );
    });

    it('says an own form a step also uses stays with that step', async () => {
      confirm().mockRejectedValueOnce(undefined);
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
        data: [
          step('admin', 'Administrative check', 1),
          step('tech', 'Technical assessment', 2, 'form-1'),
        ],
      } as any);
      renderApp();
      const dialog = await openDialog('Replace form');
      await userEvent.click(
        within(dialog).getByRole('button', { name: /Blank form/ }),
      );
      await userEvent.type(within(dialog).getByRole('textbox'), 'New one');
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Create form' }),
      );
      expect(confirm()).toHaveBeenCalledWith(
        'Replace Form of Autumn call?',
        'The application stops using Form of Autumn call. It stays on: Technical assessment.',
        expect.anything(),
      );
    });

    it('makes an own copy of a shared form, which stays for the others', async () => {
      vi.mocked(proposalProtectedCallsList).mockResolvedValue(
        page([{ ...CALLS[0], compliance_checklist_shared: true }]),
      );
      vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
        data: { uuid: 'form-1', name: 'Form of Autumn call', can_edit: false },
      } as any);
      renderApp();
      await userEvent.click(
        await screen.findByRole('button', { name: 'Make a copy' }),
      );
      expect(confirm()).toHaveBeenCalledWith(
        'Replace Form of Autumn call?',
        expect.stringContaining('stays available'),
        expect.anything(),
      );
      await waitFor(() =>
        expect(proposalProtectedCallsStartApplicationForm).toHaveBeenCalledWith(
          {
            path: { uuid: 'autumn' },
            body: {
              source: 'template',
              checklist: 'form-1',
              name: 'Form of Autumn call',
              replace: true,
              replacing: 'form-1',
            },
          },
        ),
      );
    });

    it('offers neither once the call has proposals', async () => {
      vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
        data: { has_proposals: true },
      } as any);
      renderApp();
      expect(await screen.findByText('Describe your aims')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Replace form' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Make a copy' })).toBeNull();
    });
  });

  describe('starting a step form of the call’s own', () => {
    beforeEach(() => {
      vi.mocked(proposalProtectedCallsWorkflowStepsStartForm).mockResolvedValue(
        { data: {} } as any,
      );
      vi.mocked(proposalProtectedCallsStepChecklistsList).mockResolvedValue({
        data: [{ uuid: 'step-template', name: 'Portal step form' }],
      } as any);
    });

    const startedWith = () =>
      vi.mocked(proposalProtectedCallsWorkflowStepsStartForm).mock.calls[0][0];

    const withSteps = (...steps: object[]) =>
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
        data: steps,
      } as any);

    it('adds a form from a template to a step without one, and opens it', async () => {
      renderAt(stepsHref('autumn'));
      const row = (
        await screen.findAllByRole('button', { name: 'Add a form' })
      )[0];
      await userEvent.click(row);
      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText('Autumn call: Administrative check'),
      ).toBeTruthy();
      await userEvent.selectOptions(
        await within(dialog).findByRole('combobox'),
        'step-template',
      );
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Create form' }),
      );
      await waitFor(() =>
        expect(
          proposalProtectedCallsWorkflowStepsStartForm,
        ).toHaveBeenCalledWith({
          path: { uuid: 'autumn', obj_uuid: 'admin' },
          body: {
            source: 'template',
            checklist: 'step-template',
            name: 'Portal step form',
            replace: false,
            replacing: null,
          },
        }),
      );
      expect(confirm()).not.toHaveBeenCalled();
      expect(
        vi.mocked(proposalProtectedCallsStepChecklistsList).mock.calls[0][0]
          .query,
      ).toEqual({ customer_uuid: 'customer-1', call_uuid: 'autumn' });
      await waitFor(() =>
        expect(window.location.pathname).toBe('/steps/admin/'),
      );
    });

    const blankStepForm = async () => {
      renderAt(stepsHref('autumn'));
      await userEvent.click(
        (await screen.findAllByRole('button', { name: 'Add a form' }))[0],
      );
      const dialog = await screen.findByRole('dialog');
      await userEvent.click(
        within(dialog).getByRole('button', { name: /Blank form/ }),
      );
      await userEvent.type(within(dialog).getByRole('textbox'), 'Ours');
      return within(dialog).getByRole('button', { name: 'Create form' });
    };

    it('reads the checks again once the form has started', async () => {
      const create = await blankStepForm();
      const checks = vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mock
        .calls.length;
      await userEvent.click(create);
      await waitFor(() =>
        expect(
          vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mock.calls
            .length,
        ).toBeGreaterThan(checks),
      );
    });

    it('sends one request for a double click', async () => {
      const create = await blankStepForm();
      // No pause between the clicks, as in a browser: React has not
      // re-rendered the pending button when the second one lands.
      await userEvent.setup({ delay: null }).dblClick(create);
      await waitFor(() =>
        expect(window.location.pathname).toBe('/steps/admin/'),
      );
      expect(
        proposalProtectedCallsWorkflowStepsStartForm,
      ).toHaveBeenCalledTimes(1);
    });

    it('reloads the steps when the server refuses, a form being set meanwhile', async () => {
      vi.mocked(proposalProtectedCallsWorkflowStepsStartForm).mockRejectedValue(
        {
          response: {
            status: 400,
            data: { replace: ['This step already has a form.'] },
          },
        },
      );
      const create = await blankStepForm();
      const loads = vi.mocked(proposalProtectedCallsWorkflowStepsList).mock
        .calls.length;
      await userEvent.click(create);
      await waitFor(() =>
        expect(
          vi.mocked(proposalProtectedCallsWorkflowStepsList).mock.calls.length,
        ).toBeGreaterThan(loads),
      );
      expect(useNotify().showError).toHaveBeenCalledWith(
        expect.stringMatching(/another form was set meanwhile/),
      );
      // Nothing more is asked or sent: the user chooses again on the page.
      expect(
        proposalProtectedCallsWorkflowStepsStartForm,
      ).toHaveBeenCalledTimes(1);
    });

    it('reloads the steps when the form the user agreed to replace changed meanwhile', async () => {
      vi.mocked(proposalProtectedCallsWorkflowStepsStartForm).mockRejectedValue(
        {
          response: {
            status: 400,
            data: {
              replacing: [
                "The step's form changed meanwhile. Reload and try again.",
              ],
            },
          },
        },
      );
      const create = await blankStepForm();
      const loads = vi.mocked(proposalProtectedCallsWorkflowStepsList).mock
        .calls.length;
      await userEvent.click(create);
      await waitFor(() =>
        expect(
          vi.mocked(proposalProtectedCallsWorkflowStepsList).mock.calls.length,
        ).toBeGreaterThan(loads),
      );
      expect(useNotify().showError).toHaveBeenCalledWith(
        expect.stringMatching(/another form was set meanwhile/),
      );
      // Nothing more is asked or sent: the user chooses again on the page.
      expect(
        proposalProtectedCallsWorkflowStepsStartForm,
      ).toHaveBeenCalledTimes(1);
    });

    it('asks before a new form drops unsaved changes', async () => {
      // Two steps use the form: this one may make a copy of its own.
      renderAt(stepFormHref('autumn', 'tech'));
      await userEvent.type(
        await screen.findByDisplayValue('Your science'),
        ' in detail',
      );
      confirm().mockRejectedValueOnce(undefined);
      await userEvent.click(
        screen.getByRole('button', { name: 'Make a copy for this step' }),
      );
      expect(confirm()).toHaveBeenCalledWith(
        'Discard your changes?',
        expect.anything(),
        expect.anything(),
      );
      expect(
        proposalProtectedCallsWorkflowStepsStartForm,
      ).not.toHaveBeenCalled();
      expect(screen.getByDisplayValue('Your science in detail')).toBeTruthy();
    });

    it('copies the form of another step, picked by call and step', async () => {
      renderAt(stepFormHref('autumn', 'admin'));
      await userEvent.click(
        await screen.findByRole('button', { name: 'Add a form' }),
      );
      const dialog = await screen.findByRole('dialog');
      await userEvent.click(
        within(dialog).getByRole('button', { name: /From another step/ }),
      );
      const [callSelect, stepSelect] = within(dialog).getAllByRole('combobox');
      expect((callSelect as HTMLSelectElement).value).toBe('autumn');
      await waitFor(() =>
        expect(
          within(stepSelect)
            .getAllByRole('option')
            .map((option) => option.textContent),
        ).toEqual([
          'Choose a step',
          'Technical assessment: Form step-form',
          'Panel review: Form step-form',
          'Final report: Form report-form',
        ]),
      );
      await userEvent.selectOptions(stepSelect, 'report');
      expect(
        (within(dialog).getByRole('textbox') as HTMLInputElement).value,
      ).toBe('Form report-form');
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Create form' }),
      );
      await waitFor(() =>
        expect(startedWith().body).toMatchObject({
          source: 'step',
          step: 'report',
          name: 'Form report-form',
          replace: false,
          replacing: null,
        }),
      );
    });

    it('starts a blank step form once it has a name', async () => {
      renderAt(stepFormHref('autumn', 'admin'));
      await userEvent.click(
        await screen.findByRole('button', { name: 'Add a form' }),
      );
      const dialog = await screen.findByRole('dialog');
      await userEvent.click(
        within(dialog).getByRole('button', { name: /Blank form/ }),
      );
      await userEvent.type(within(dialog).getByRole('textbox'), 'Checks');
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Create form' }),
      );
      await waitFor(() =>
        expect(startedWith().body).toMatchObject({
          source: 'blank',
          name: 'Checks',
        }),
      );
    });

    it('makes a copy for a step whose form other steps use, which they keep', async () => {
      renderAt(stepFormHref('autumn', 'tech'));
      await userEvent.click(
        await screen.findByRole('button', {
          name: 'Make a copy for this step',
        }),
      );
      expect(confirm()).toHaveBeenCalledWith(
        'Replace Form step-form?',
        'This step stops using Form step-form. It stays on: Panel review.',
        expect.anything(),
      );
      await waitFor(() =>
        expect(startedWith()).toEqual({
          path: { uuid: 'autumn', obj_uuid: 'tech' },
          body: {
            source: 'step',
            step: 'tech',
            name: 'Form step-form',
            replace: true,
            replacing: 'step-form',
          },
        }),
      );
    });

    it('asks before replacing a form only this step uses, which is deleted unless filled in', async () => {
      confirm().mockRejectedValueOnce(undefined);
      renderAt(stepFormHref('autumn', 'report'));
      expect(
        screen.queryByRole('button', { name: 'Make a copy for this step' }),
      ).toBeNull();
      await userEvent.click(
        await screen.findByRole('button', { name: 'Replace form' }),
      );
      const dialog = await screen.findByRole('dialog');
      await userEvent.click(
        within(dialog).getByRole('button', { name: /Blank form/ }),
      );
      await userEvent.type(within(dialog).getByRole('textbox'), 'New one');
      const create = within(dialog).getByRole('button', {
        name: 'Create form',
      });
      await userEvent.click(create);
      expect(confirm()).toHaveBeenCalledWith(
        'Replace Form report-form?',
        expect.stringContaining(
          'It is deleted with its questions, unless someone has already filled it in.',
        ),
        expect.anything(),
      );
      expect(
        proposalProtectedCallsWorkflowStepsStartForm,
      ).not.toHaveBeenCalled();
      await userEvent.click(create);
      await waitFor(() =>
        expect(startedWith().body).toMatchObject({
          source: 'blank',
          replace: true,
          replacing: 'report-form',
        }),
      );
    });

    it('makes an own copy of a shared step form, which stays for the others', async () => {
      withSteps(
        step('report', 'Final report', 1, 'report-form', {
          checklist_shared: true,
        }),
      );
      vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
        data: { uuid: 'report-form', can_edit: false },
      } as any);
      renderAt(stepFormHref('autumn', 'report'));
      await userEvent.click(
        await screen.findByRole('button', { name: 'Make a copy' }),
      );
      expect(confirm()).toHaveBeenCalledWith(
        'Replace Form report-form?',
        expect.stringContaining('stays available'),
        expect.anything(),
      );
      await waitFor(() =>
        expect(startedWith().body).toEqual({
          source: 'step',
          step: 'report',
          name: 'Form report-form',
          replace: true,
          replacing: 'report-form',
        }),
      );
    });

    it('offers no change of form once proposals have reached the step', async () => {
      withSteps(
        step('tech', 'Technical assessment', 1, 'step-form', {
          checklist_locked: true,
        }),
        step('panel', 'Panel review', 2, 'step-form'),
        step('admin', 'Administrative check', 3, null, {
          checklist_locked: true,
        }),
      );
      renderAt(stepFormHref('autumn', 'tech'));
      expect(
        await screen.findByText('Proposals have reached this step'),
      ).toBeTruthy();
      await screen.findByText('Describe your aims');
      expect(screen.queryByRole('button', { name: 'Replace form' })).toBeNull();
      expect(
        screen.queryByRole('button', { name: 'Make a copy for this step' }),
      ).toBeNull();
    });

    it('marks fixed and shared forms in the step list', async () => {
      withSteps(
        step('tech', 'Technical assessment', 1, 'step-form', {
          checklist_locked: true,
          checklist_shared: true,
        }),
        step('admin', 'Administrative check', 2, null, {
          checklist_locked: true,
        }),
        step('report', 'Final report', 3, 'report-form'),
      );
      renderAt(stepsHref('autumn'));
      const link = (name: RegExp) => screen.findByRole('link', { name });
      // The tooltips' sentences are read out too: they show on hover only.
      expect((await link(/^Technical assessment/)).textContent).toMatch(
        /Proposals have reached this step.*Shared.*Also used by other calls/,
      );
      expect((await link(/^Administrative check/)).textContent).toContain(
        'Proposals have reached this step',
      );
      const report = (await link(/^Final report/)).textContent;
      expect(report).not.toContain('Proposals have reached');
      expect(report).not.toContain('Shared');
    });

    it('offers no form to a step without one that proposals have reached', async () => {
      withSteps(
        step('admin', 'Administrative check', 1, null, {
          checklist_locked: true,
        }),
        step('decision', 'Allocation decision', 2),
      );
      renderAt(stepsHref('autumn'));
      await screen.findByRole('list', { name: 'Workflow steps' });
      // Only the step proposals have not reached gets the button.
      expect(
        await screen.findAllByRole('button', { name: 'Add a form' }),
      ).toHaveLength(1);
      replace(stepFormHref('autumn', 'admin'));
      expect(await screen.findByText(/Proposals have reached it/)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Add a form' })).toBeNull();
    });
  });

  describe('Form templates', () => {
    const TEMPLATES = [
      {
        uuid: 'ours',
        name: 'Our application form',
        checklist_type: 'proposal_compliance',
        questions_count: 3,
        customer: 'customer-1',
        customer_name: 'Science Org',
        can_edit: true,
      },
      {
        uuid: 'portal',
        name: 'Portal review form',
        checklist_type: 'workflow_step',
        questions_count: 1,
        customer: null,
        customer_name: null,
        can_edit: false,
      },
    ];

    /** Signs in someone who may create calls in the organization. */
    const asOrganizer = () => {
      signIn([
        ...managerOf('autumn', 'spring'),
        {
          role_name: 'CUSTOMER.CALL_ORGANIZER',
          scope_type: 'call_organizer',
          scope_uuid: 'organizer-1',
          expiration_time: null,
        },
      ]);
      vi.mocked(rolesList).mockResolvedValue(
        page([
          { name: 'CALL.MANAGER', permissions: ['CALL.UPDATE'] },
          {
            name: 'CUSTOMER.CALL_ORGANIZER',
            permissions: ['CALL.UPDATE', 'CALL.CREATE'],
          },
        ]),
      );
    };

    beforeEach(() => {
      vi.mocked(callManagingOrganisationsList).mockResolvedValue(
        page([
          {
            uuid: 'organizer-1',
            customer_uuid: 'customer-1',
            customer_name: 'Science Org',
          },
          {
            uuid: 'organizer-2',
            customer_uuid: 'customer-2',
            customer_name: 'Other Org',
          },
        ]),
      );
      vi.mocked(checklistsAdminList).mockResolvedValue(page(TEMPLATES));
    });

    it('lets a call manager who may not create calls only read them', async () => {
      vi.mocked(checklistsAdminList).mockResolvedValue(
        page(TEMPLATES.map((item) => ({ ...item, can_edit: false }))),
      );
      vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
        data: { can_edit: false },
      } as never);
      renderAt(formHref('autumn'));
      await userEvent.click(await screen.findByText('Form templates'));
      const ours = await screen.findByRole('link', {
        name: /^Our application form/,
      });
      expect(ours.textContent).toContain('Read-only');
      expect(screen.queryByRole('button', { name: 'New template' })).toBeNull();
      expect(screen.queryByRole('button', { name: /^Actions for/ })).toBeNull();
      await userEvent.click(ours);
      expect(
        await screen.findByText(
          /Only staff and the call organizers of Science Org can change/,
        ),
      ).toBeTruthy();
      expect(
        screen.getByRole('button', { name: 'Preview the whole form' }),
      ).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Make a copy' })).toBeNull();
    });

    it('lists the templates by kind, the portal’s read-only', async () => {
      asOrganizer();
      renderAt(templatesHref('autumn'));
      const ours = await screen.findByRole('link', {
        name: /^Our application form/,
      });
      expect(ours.textContent).toContain('Science Org');
      expect(ours.textContent).toContain('3 questions');
      const portal = await screen.findByRole('link', {
        name: /^Portal review form/,
      });
      expect(portal.textContent).toContain('Whole portal');
      expect(portal.textContent).toContain('Read-only');
      expect(
        screen.getByRole('button', {
          name: 'Actions for Our application form',
        }),
      ).toBeTruthy();
      expect(
        screen.queryByRole('button', {
          name: 'Actions for Portal review form',
        }),
      ).toBeNull();
      expect(
        vi.mocked(checklistsAdminList).mock.calls[0][0].query,
      ).toMatchObject({
        is_form_template: true,
        checklist_type__in: ['proposal_compliance', 'workflow_step'],
      });
    });

    it('makes a blank template of the call’s organization and opens it', async () => {
      asOrganizer();
      vi.mocked(checklistsAdminCreate).mockResolvedValue({
        data: { uuid: 'new-template' },
      } as any);
      renderAt(templatesHref('autumn'));
      await userEvent.click(
        (await screen.findAllByRole('button', { name: 'New template' }))[0],
      );
      const dialog = await screen.findByRole('dialog');
      const [kind, organization] = within(dialog).getAllByRole('combobox');
      await userEvent.selectOptions(kind, 'workflow_step');
      // Only the organizations the user may create calls in.
      expect(
        within(organization)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['Science Org']);
      await userEvent.type(within(dialog).getByRole('textbox'), 'Panel form');
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Create template' }),
      );
      await waitFor(() =>
        expect(checklistsAdminCreate).toHaveBeenCalledWith({
          body: {
            name: 'Panel form',
            customer: 'customer-1',
            checklist_type: 'workflow_step',
          },
        }),
      );
      await waitFor(() =>
        expect(window.location.pathname).toBe('/templates/new-template/'),
      );
    });

    it('saves a call’s application form as a template', async () => {
      asOrganizer();
      vi.mocked(checklistsAdminDuplicate).mockResolvedValue({
        data: { uuid: 'saved' },
      } as any);
      renderApp('autumn');
      await userEvent.click(
        await screen.findByRole('button', { name: 'Save as template' }),
      );
      const dialog = await screen.findByRole('dialog');
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Save template' }),
      );
      await waitFor(() =>
        expect(checklistsAdminDuplicate).toHaveBeenCalledWith({
          path: { uuid: 'form-1' },
          body: { name: 'Form of Autumn call', customer: 'customer-1' },
        }),
      );
    });

    it('offers no Save as template to a call manager who may not create calls', async () => {
      renderApp('autumn');
      await screen.findByText('Form of Autumn call');
      await screen.findAllByText('Describe your aims');
      expect(
        screen.queryByRole('button', { name: 'Save as template' }),
      ).toBeNull();
    });

    it('says why a template is read-only, and offers a copy of it', async () => {
      asOrganizer();
      vi.mocked(checklistsAdminList).mockResolvedValue(
        page([{ ...TEMPLATES[0], can_edit: false }, TEMPLATES[1]]),
      );
      vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
        data: { can_edit: false },
      } as never);
      const { unmount } = renderAt(templateHref('ours', 'autumn'));
      expect(await screen.findByText(/not a copy of it/)).toBeTruthy();
      unmount();
      renderAt(templateHref('portal', 'autumn'));
      expect(
        await screen.findByText(/is shared by the whole portal/),
      ).toBeTruthy();
      await userEvent.click(
        screen.getByRole('button', { name: 'Make a copy' }),
      );
      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Name' })
          .value,
      ).toBe('Portal review form');
    });

    it('opens a template in the editor', async () => {
      asOrganizer();
      renderAt(templateHref('ours', 'autumn'));
      expect(
        await screen.findByRole('heading', { name: 'Our application form' }),
      ).toBeTruthy();
      expect(
        (await screen.findAllByText('Describe your aims')).length,
      ).toBeGreaterThan(0);
      // A template has no call's built-in parts around it.
      expect(screen.queryByText('Project team')).toBeNull();
    });

    it('keeps a template open that was opened without a call', async () => {
      asOrganizer();
      renderAt(templateHref('ours', undefined, 'question-1'));
      expect(
        await screen.findByRole('heading', { name: 'Our application form' }),
      ).toBeTruthy();
      await waitFor(() => expect(window.location.search).toContain('call='));
      expect(window.location.pathname).toBe('/templates/ours/');
      expect(window.location.search).toContain('question=question1');
    });

    it('is the only page of its group for someone without a call', async () => {
      asOrganizer();
      vi.mocked(proposalProtectedCallsList).mockResolvedValue(page([]));
      renderAt(templatesHref());
      expect(
        await screen.findByRole('button', { name: 'Form templates' }),
      ).toBeTruthy();
      expect(
        screen.queryByRole('button', { name: 'Call template' }),
      ).toBeNull();
    });

    it('waits for the calls, and tells when they fail, before saying there is no access', async () => {
      let fail: (reason: Error) => void;
      vi.mocked(proposalProtectedCallsList).mockReturnValue(
        new Promise((_resolve, reject) => {
          fail = reject;
        }) as never,
      );
      renderAt(templatesHref());
      await waitFor(() =>
        expect(callManagingOrganisationsList).toHaveBeenCalled(),
      );
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
      const denied = 'You have no access to form templates';
      expect(screen.queryByText(denied)).toBeNull();
      await act(() => Promise.resolve(fail(new Error('500'))));
      expect(
        await screen.findByText('Could not load your calls and organizations'),
      ).toBeTruthy();
      expect(screen.queryByText(denied)).toBeNull();
    });

    it('gives no reason for a read-only template before it knows the user', async () => {
      asOrganizer();
      vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
        data: { can_edit: false },
      } as never);
      let answer: (value: unknown) => void;
      vi.mocked(callManagingOrganisationsList).mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        }) as never,
      );
      renderAt(templateHref('ours', 'autumn'));
      await screen.findByRole('heading', { name: 'Our application form' });
      await waitFor(() => expect(checklistsAdminRetrieve).toHaveBeenCalled());
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(screen.queryByText('This template is read-only')).toBeNull();
      act(() =>
        answer(
          page([
            {
              uuid: 'organizer-1',
              customer_uuid: 'customer-1',
              customer_name: 'Science Org',
            },
          ]),
        ),
      );
      expect(await screen.findByText(/not a copy of it/)).toBeTruthy();
    });

    it('warns that unsaved changes are not in the template, and keeps them', async () => {
      asOrganizer();
      renderApp('autumn');
      await userEvent.click(
        (await screen.findAllByText('Describe your aims'))[0],
      );
      await userEvent.type(
        await screen.findByDisplayValue('Describe your aims'),
        ' in detail',
      );
      await userEvent.click(
        await screen.findByRole('button', { name: 'Save as template' }),
      );
      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText('The open question has unsaved changes'),
      ).toBeTruthy();
      expect(hasUnsavedChanges()).toBe(true);
    });

    it('makes one template however fast it is submitted, and tells its final name', async () => {
      asOrganizer();
      vi.mocked(checklistsAdminDuplicate).mockResolvedValue({
        data: { uuid: 'saved', name: 'Form of Autumn call (Science Org)' },
      } as any);
      renderApp('autumn');
      await userEvent.click(
        await screen.findByRole('button', { name: 'Save as template' }),
      );
      const save = await screen.findByRole('button', { name: 'Save template' });
      // Both before the button shows it is busy, as userEvent cannot.
      act(() => {
        save.click();
        save.click();
      });
      await waitFor(() =>
        expect(vi.mocked(useNotify)().showSuccess).toHaveBeenCalledWith(
          'Saved as a template. New forms can start from it now. The name was in use, so it is called Form of Autumn call (Science Org).',
        ),
      );
      expect(checklistsAdminDuplicate).toHaveBeenCalledTimes(1);
    });

    it('does not let staff share a form with the portal because the organizations failed to load', async () => {
      vi.mocked(usersMeRetrieve).mockResolvedValue({
        data: {
          uuid: 'user-1',
          is_staff: true,
          permissions: [],
          micro_apps: { 'call-designer': true },
        },
      } as any);
      const loaded = vi
        .mocked(callManagingOrganisationsList)
        .getMockImplementation();
      vi.mocked(callManagingOrganisationsList).mockRejectedValue(
        new Error('500'),
      );
      renderApp('autumn');
      await userEvent.click(
        await screen.findByRole('button', { name: 'Save as template' }),
      );
      const dialog = await screen.findByRole('dialog');
      const save = within(dialog).getByRole<HTMLButtonElement>('button', {
        name: 'Save template',
      });
      expect(
        await within(dialog).findAllByText('Could not load your organizations'),
      ).not.toHaveLength(0);
      expect(save.disabled).toBe(true);
      vi.mocked(callManagingOrganisationsList).mockImplementation(loaded);
      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Reload' }),
      );
      expect(
        (await within(dialog).findByRole<HTMLSelectElement>('combobox')).value,
      ).toBe('customer-1');
      expect(save.disabled).toBe(false);
    });

    it('tells staff which calls a change to a template reaches', async () => {
      vi.mocked(usersMeRetrieve).mockResolvedValue({
        data: {
          uuid: 'user-1',
          is_staff: true,
          permissions: [],
          micro_apps: { 'call-designer': true },
        },
      } as any);
      renderAt(templateHref('ours', 'autumn'));
      expect(
        await screen.findByText('Changes here can reach calls'),
      ).toBeTruthy();
    });

    it('saves only a step form as a template from a step', async () => {
      asOrganizer();
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
        data: [step('tech', 'Technical assessment', 1, 'form-1')],
      } as any);
      // The step fills in the application form.
      const { unmount } = renderAt(stepFormHref('autumn', 'tech'));
      await screen.findAllByText('Describe your aims');
      expect(
        screen.queryByRole('button', { name: 'Save as template' }),
      ).toBeNull();
      unmount();
      vi.mocked(checklistsAdminRetrieve).mockResolvedValue({
        data: {
          uuid: 'form-1',
          url: '/checklists/form-1/',
          name: 'Review',
          checklist_type: 'workflow_step',
        },
      } as any);
      renderAt(stepFormHref('autumn', 'tech'));
      expect(
        await screen.findByRole('button', { name: 'Save as template' }),
      ).toBeTruthy();
    });
  });

  it('says so when the form cannot be loaded', async () => {
    vi.mocked(checklistsAdminRetrieve).mockRejectedValue(new Error('500'));
    renderApp();
    expect(await screen.findByText('Could not load the form')).toBeTruthy();
  });

  describe('Steps', () => {
    const renderSteps = () => {
      // The table reads its rows as the API sends them, headers included.
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
        data: STEPS,
        response: {
          headers: new Headers({
            'content-type': 'application/json',
            'x-result-count': `${STEPS.length}`,
          }),
        },
      } as any);
      vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
        data: { uuid: 'autumn', name: 'Autumn call', state: 'draft' },
      } as any);
      return renderAt(workflowStepsHref('autumn'));
    };

    it("lists the call's workflow steps, each step's form linked in the app", async () => {
      renderSteps();
      expect(
        await screen.findByRole('heading', { name: 'Steps' }),
      ).toBeTruthy();
      expect(
        (await screen.findAllByText('Technical assessment')).length,
      ).toBeGreaterThan(0);
      expect(
        screen.getAllByText('Administrative check').length,
      ).toBeGreaterThan(0);
      expect(
        vi
          .mocked(proposalProtectedCallsRetrieve)
          .mock.calls.some(([options]) => options.path.uuid === 'autumn'),
      ).toBe(true);
    });

    it('groups the menu as Forms, Workflow, Review and Templates', async () => {
      renderApp();
      await screen.findByRole('button', { name: /^Checks/ });
      // Each group's label, then its entries; Checks reads forms and workflow.
      expect(document.body.textContent).toMatch(
        /Forms\s*Application form\s*Project details fields\s*Step forms\d*\s*Workflow\s*Steps\s*Evaluator roles\s*Schedule\s*Notifications\s*Review\s*Checks\d*\s*Templates\s*Call template\s*Form templates/,
      );
    });

    it('opens from the Workflow group of the menu', async () => {
      renderApp();
      await screen.findByText('Form of Autumn call');
      await userEvent.click(screen.getByRole('button', { name: /^Steps$/ }));
      expect(window.location.pathname).toBe('/workflow/steps/');
      expect(callInUrl()).toBe('autumn');
    });

    it('leads from a step to the rules of its mail', async () => {
      renderSteps();
      const row = await screen.findByRole('row', {
        name: /Technical assessment/,
      });
      await userEvent.click(
        within(row).getByRole('button', { name: 'Actions' }),
      );
      await userEvent.click(
        await screen.findByRole('menuitem', { name: 'Notifications' }),
      );
      await waitFor(() =>
        expect(window.location.pathname).toBe('/workflow/notifications/'),
      );
      expect(callInUrl()).toBe('autumn');
      expect(new URLSearchParams(window.location.search).get('step')).toBe(
        'tech',
      );
      expect(
        await screen.findByRole('heading', { name: 'Notifications' }),
      ).toBeTruthy();
    });
  });

  describe('Evaluator roles', () => {
    const ROLES = [
      {
        uuid: 'rapporteur',
        name: 'Rapporteur',
        eligible_from: 'panel:member',
        min_holders: 2,
        max_holders: 2,
        allows_lead: true,
        eligible_count: null,
        holders_warning: null,
      },
      {
        uuid: 'spare',
        name: 'Spare expert',
        eligible_from: 'any_user',
        min_holders: 1,
        max_holders: null,
        allows_lead: false,
        eligible_count: null,
        holders_warning: null,
      },
    ];

    // The steps using a role are in its expanded row.
    const expandRapporteur = async () =>
      userEvent.click(
        await screen.findByRole('button', { name: 'Expand Rapporteur' }),
      );

    beforeEach(() => {
      // The table reads its rows as the API sends them, headers included.
      vi.mocked(proposalProtectedCallsProposalRolesList).mockResolvedValue({
        data: ROLES,
        response: {
          headers: new Headers({
            'content-type': 'application/json',
            'x-result-count': `${ROLES.length}`,
          }),
        },
      } as any);
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue(
        page([
          step('assign', 'Rapporteur assignment', 1, null, {
            assigns_roles: ['rapporteur'],
          }),
          step('report', 'Individual reports', 2, null, {
            contributor_proposal_role_uuid: 'rapporteur',
          }),
          step('old', 'Old consensus', 3, null, {
            is_enabled: false,
            completer_proposal_role: 'rapporteur',
          }),
        ]),
      );
      vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
        data: { uuid: 'autumn', name: 'Autumn call', state: 'draft' },
      } as any);
    });

    it('opens from the Workflow group of the menu', async () => {
      renderApp();
      await screen.findByText('Form of Autumn call');
      await userEvent.click(
        screen.getByRole('button', { name: /^Evaluator roles$/ }),
      );
      expect(window.location.pathname).toBe('/workflow/evaluator-roles/');
      expect(callInUrl()).toBe('autumn');
    });

    it('names the steps using each role, disabled ones too', async () => {
      renderAt(evaluatorRolesHref('autumn'));
      expect(
        await screen.findByRole('heading', { name: 'Evaluator roles' }),
      ).toBeTruthy();
      await expandRapporteur();
      await screen.findByRole('button', { name: 'Rapporteur assignment' });
      const usedBy = document.body.textContent;
      expect(usedBy).toMatch(/Picked in:?\s*Rapporteur assignment/);
      expect(usedBy).toMatch(/Completes:?\s*Old consensus \(disabled\)/);
      expect(usedBy).toMatch(/Contributes to:?\s*Individual reports/);
      expect(screen.getByText('Not used')).toBeTruthy();
    });

    it('reads the steps again on Refresh', async () => {
      renderAt(evaluatorRolesHref('autumn'));
      expect(await screen.findByText('Not used')).toBeTruthy();
      // Another call manager has the step hand its slots to the spare role.
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue(
        page([
          step('report', 'Individual reports', 2, null, {
            contributor_proposal_role_uuid: 'rapporteur',
            delegable_proposal_role_uuid: 'spare',
          }),
        ]),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
      await userEvent.click(
        screen.getByRole('button', { name: 'Expand Spare expert' }),
      );
      await waitFor(() =>
        expect(document.body.textContent).toMatch(
          /Takes handed-over slots in:?\s*Individual reports/,
        ),
      );
      expect(screen.queryByText('Not used')).toBeNull();
    });

    it("opens a step's settings at the setting naming the role", async () => {
      renderAt(evaluatorRolesHref('autumn'));
      await expandRapporteur();
      await userEvent.click(
        await screen.findByRole('button', { name: 'Individual reports' }),
      );
      await waitFor(() => expect(useModal().openDialog).toHaveBeenCalled());
      const [, options] = vi.mocked(useModal().openDialog).mock.lastCall;
      expect(options.resolve.step.uuid).toBe('report');
      expect(options.resolve.initialPage).toBe('participants');
      expect(options.resolve.initialField).toBe('contributor_source');
    });

    it('shows how evaluators are picked', async () => {
      vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
        data: {
          uuid: 'autumn',
          name: 'Autumn call',
          state: 'draft',
          evaluators_need_availability: true,
          evaluator_picks_need_approval: false,
          evaluator_workload_limit: 4,
        },
      } as any);
      renderAt(evaluatorRolesHref('autumn'));
      expect(await screen.findByText('How evaluators are picked')).toBeTruthy();
      expect(document.body.textContent).toMatch(
        /Only available experts.*Yes.*Picks need a call manager's approval.*No.*Workload warning.*After 4 proposals in a round/s,
      );
    });

    it('saves an evaluator pick setting', async () => {
      vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
        data: {},
      } as any);
      renderAt(evaluatorRolesHref('autumn'));
      await userEvent.click(
        await screen.findByTestId('edit-evaluator_picks_need_approval'),
      );
      const [, dialog] = vi.mocked(useModal().openDialog).mock.lastCall as any;
      await act(() =>
        dialog.resolve.callback({ evaluator_picks_need_approval: true }),
      );
      expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'autumn' },
        body: { evaluator_picks_need_approval: true },
      });
    });

    it('takes a workload warning the call can keep', async () => {
      renderAt(evaluatorRolesHref('autumn'));
      await userEvent.click(
        await screen.findByTestId('edit-evaluator_workload_limit'),
      );
      const [, dialog] = vi.mocked(useModal().openDialog).mock.lastCall as any;
      const { validate } = dialog.resolve.fieldProps;
      for (const refused of ['0', '2.5', '-1', '32768']) {
        expect(validate(refused)).toMatch(/whole number from 1 to 32767/);
      }
      for (const taken of ['1', '32767', '', null]) {
        expect(validate(taken)).toBeUndefined();
      }
    });

    it('keeps the roles of an archived call read-only', async () => {
      vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
        data: { uuid: 'autumn', name: 'Autumn call', state: 'archived' },
      } as any);
      renderAt(evaluatorRolesHref('autumn'));
      await expandRapporteur();
      await screen.findByText('Rapporteur assignment');
      expect(
        screen.queryByRole('button', { name: 'Rapporteur assignment' }),
      ).toBeNull();
      const disabled = (element: HTMLElement) =>
        element.hasAttribute('disabled') ||
        element.getAttribute('aria-disabled') === 'true';
      expect(
        disabled(screen.getByTestId('edit-evaluator_picks_need_approval')),
      ).toBe(true);
      expect(disabled(screen.getByRole('button', { name: 'Add' }))).toBe(true);
    });
  });

  describe('Call template', () => {
    const change = (field: string, kind = 'behaviour') => ({
      field,
      kind,
      old: 1,
      new: 2,
      added: [],
      removed: [],
    });
    const showCall = (extra: object = {}, changes: object = {}) => {
      vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
        data: {
          uuid: 'autumn',
          name: 'Autumn call',
          state: 'draft',
          has_proposals: false,
          template_uuid: 'regular',
          template_name: 'Regular Access',
          template_version: 3,
          template_latest_version: 3,
          ...extra,
        },
      } as any);
      vi.mocked(proposalProtectedCallsWorkflowDiffRetrieve).mockResolvedValue({
        data: {
          changes: {
            steps: [],
            // The call's own name always differs from its template's.
            call: [change('name', 'cosmetic')],
            proposal_roles: [],
            panels: [],
            forms: [],
            summary: { behaviour: 0, cosmetic: 1 },
            ...changes,
          },
        },
      } as any);
      renderAt(callTemplateHref('autumn'));
    };
    const button = (name: string) =>
      screen.findByRole<HTMLButtonElement>('button', { name });

    it('opens from the Templates group of the menu', async () => {
      renderApp();
      await screen.findByText('Form of Autumn call');
      await userEvent.click(
        screen.getByRole('button', { name: /^Call template$/ }),
      );
      expect(window.location.pathname).toBe('/workflow/template/');
      expect(callInUrl()).toBe('autumn');
    });

    it('says an unchanged call matches its template', async () => {
      showCall();
      expect(
        await screen.findByText('This call matches the template.'),
      ).toBeTruthy();
      expect(screen.getByText('Regular Access')).toBeTruthy();
    });

    it('lists the changed steps apart from the changed settings', async () => {
      showCall(
        {},
        {
          steps: [
            {
              key: 'admin',
              name: 'Administrative check',
              old_name: null,
              change: 'changed',
              kind: 'behaviour',
              moved: false,
              fields: [change('duration_in_days')],
            },
          ],
          call: [change('name', 'cosmetic'), change('target_decision_days')],
        },
      );
      const workflow = await screen.findByRole('region', { name: 'Workflow' });
      expect(
        await within(workflow).findByText('Administrative check'),
      ).toBeTruthy();
      expect(within(workflow).getByText('Behavior')).toBeTruthy();
      expect(within(workflow).getByText(/1 → 2/)).toBeTruthy();
      const settings = screen.getByRole('region', { name: 'Call settings' });
      expect(
        await within(settings).findByText('Target decision days'),
      ).toBeTruthy();
      expect(within(settings).queryByText('Name')).toBeNull();
    });

    it('lets only staff save the call as a template', async () => {
      showCall();
      expect((await button('Save as template')).disabled).toBe(true);
    });

    it('opens the save dialog for staff', async () => {
      vi.mocked(usersMeRetrieve).mockResolvedValue({
        data: {
          uuid: 'staff',
          is_staff: true,
          permissions: [],
          micro_apps: { 'call-designer': true },
        },
      } as any);
      showCall();
      const save = await button('Save as template');
      await waitFor(() => expect(save.disabled).toBe(false));
      await userEvent.click(save);
      expect(useModal().openDialog).toHaveBeenCalled();
    });

    it('offers a new start only while the call has no proposals', async () => {
      showCall();
      const choose = await button('Choose a template');
      expect(choose.disabled).toBe(false);
      await userEvent.click(choose);
      const [, options] = vi.mocked(useModal().openDialog).mock.lastCall;
      expect(options.resolve.call.uuid).toBe('autumn');
    });

    it('says why a call with proposals cannot start again', async () => {
      showCall({ has_proposals: true });
      expect((await button('Choose a template')).disabled).toBe(true);
      // In the card, and as the disabled button's tooltip.
      expect(
        screen.getAllByText(/This call has proposals/).length,
      ).toBeTruthy();
    });

    it('compares nothing for a call that had no template', async () => {
      showCall({
        template_uuid: null,
        template_name: null,
        template_version: null,
        template_latest_version: null,
      });
      expect(
        await screen.findByText('This call was not started from a template.'),
      ).toBeTruthy();
      expect(proposalProtectedCallsWorkflowDiffRetrieve).not.toHaveBeenCalled();
    });

    it('still compares with a template deleted since', async () => {
      showCall({
        template_uuid: null,
        template_name: null,
        template_latest_version: null,
      });
      expect(await screen.findByText('Deleted since')).toBeTruthy();
      expect(
        await screen.findByText('This call matches the template.'),
      ).toBeTruthy();
    });
  });

  describe('Configure step', () => {
    it("opens the step's settings on this page, at its form", async () => {
      vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
        data: { uuid: 'autumn', state: 'draft', has_proposals: false },
      } as any);
      renderAt(stepFormHref('autumn', 'admin'));
      await userEvent.click(
        (await screen.findAllByRole('button', { name: 'Configure step' }))[0],
      );
      await waitFor(() => expect(useModal().openDialog).toHaveBeenCalled());
      const [, options] = vi.mocked(useModal().openDialog).mock.calls[0];
      expect(options.resolve.step.uuid).toBe('admin');
      expect(options.resolve.call.uuid).toBe('autumn');
      expect(options.resolve.initialField).toBe('checklist');
    });

    it("opens the step a finding names at the finding's setting", async () => {
      vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mockResolvedValue({
        data: {
          findings: [
            {
              code: 'step_no_duration',
              title: 'No duration',
              severity: 'warning',
              step: 'tech',
              step_name: 'Technical assessment',
              field: 'duration_in_days',
              message: 'The step never ends.',
              because: [],
              form: null,
              form_uuid: null,
              question: null,
              question_uuid: null,
            },
          ],
        },
      } as any);
      renderAt(checksHref('autumn'));
      await userEvent.click(
        await screen.findByRole('button', {
          name: /^Show Technical assessment/,
        }),
      );
      await waitFor(() => expect(useModal().openDialog).toHaveBeenCalled());
      const [, options] = vi.mocked(useModal().openDialog).mock.calls[0];
      expect(options.resolve.step.uuid).toBe('tech');
      expect(options.resolve.initialField).toBe('duration_in_days');
    });

    const durationFinding = (step: string) =>
      ({
        data: {
          findings: [
            {
              code: 'step_no_duration',
              title: 'No duration',
              severity: 'warning',
              step,
              step_name: 'Technical assessment',
              field: 'duration_in_days',
              message: 'The step never ends.',
              because: [],
              form: null,
              form_uuid: null,
              question: null,
              question_uuid: null,
            },
          ],
        },
      }) as any;

    it('says so when the step a finding names has been removed', async () => {
      vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mockResolvedValue(
        durationFinding('removed'),
      );
      renderAt(checksHref('autumn'));
      await userEvent.click(
        await screen.findByRole('button', {
          name: /^Show Technical assessment/,
        }),
      );
      await waitFor(() =>
        expect(useNotify().showError).toHaveBeenCalledWith(
          'This step no longer exists. The page shows the steps as they are now.',
        ),
      );
      expect(useModal().openDialog).not.toHaveBeenCalled();
    });

    it('says so when the steps cannot be read to open one', async () => {
      vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mockResolvedValue(
        durationFinding('tech'),
      );
      renderAt(checksHref('autumn'));
      const show = await screen.findByRole('button', {
        name: /^Show Technical assessment/,
      });
      const failure = new Error('502');
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockRejectedValue(
        failure,
      );
      await userEvent.click(show);
      await waitFor(() =>
        expect(useNotify().showErrorResponse).toHaveBeenCalledWith(
          failure,
          'Could not open the step.',
        ),
      );
      expect(useModal().openDialog).not.toHaveBeenCalled();
    });

    it('sends what the app does not set yet to the portal', async () => {
      const finding = (field: string, step: string | null) => ({
        code: `about_${field}`,
        title: field,
        severity: 'warning',
        step,
        step_name: step ? 'Technical assessment' : null,
        field,
        message: field,
        because: [],
        form: null,
        form_uuid: null,
        question: null,
        question_uuid: null,
      });
      vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mockResolvedValue({
        data: {
          findings: [
            finding('notification_rules', 'tech'),
            finding('rounds', null),
            finding('budgets', null),
            finding('workflow_steps', null),
          ],
        },
      } as any);
      renderAt(checksHref('autumn'));
      const href = async (name: RegExp) =>
        (await screen.findByRole('link', { name })).getAttribute('href');
      // The app's own page, open on the step.
      expect(await href(/Show Technical assessment/)).toContain(
        '/workflow/notifications/?call=autumn&step=tech',
      );
      expect(await href(/Rounds/)).toContain('/call/autumn/edit/?tab=rounds');
      expect(await href(/Resource pools/)).toContain(
        '/call/autumn/manage/?tab=resource-pools',
      );
      expect(await href(/, Steps$/)).toContain('/workflow/steps/');
    });
  });

  describe('An archived call', () => {
    beforeEach(() => {
      vi.mocked(proposalProtectedCallsList).mockResolvedValue(
        page([
          { ...CALLS[0], state: 'archived' },
          { ...CALLS[2], state: 'active' },
        ]),
      );
      vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
        data: { uuid: 'autumn', state: 'archived', has_proposals: true },
      } as any);
      vi.mocked(checklistsAdminList).mockResolvedValue(
        page([{ uuid: 'form-1' }, { uuid: 'step-form' }]),
      );
    });

    it('is marked in the picker, and a call still open opens first', async () => {
      renderApp();
      expect(await screen.findByText('This call has no form')).toBeTruthy();
      expect(callInUrl()).toBe('spring');
      await userEvent.click(
        screen.getByRole('button', { name: /Spring call/ }),
      );
      expect(
        (await screen.findAllByRole('menuitemradio')).map(
          (item) => item.textContent,
        ),
      ).toEqual(['Autumn call (archived)', 'Spring call']);
    });

    it('shows its forms read-only, with the reason', async () => {
      renderApp('autumn');
      expect(
        await screen.findByText('This form can no longer be changed'),
      ).toBeTruthy();
      expect(
        screen.getByText('This call is archived and cannot be edited.'),
      ).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Replace form' })).toBeNull();
    });

    it('offers no way to configure its steps', async () => {
      renderAt(stepsHref('autumn'));
      await screen.findByRole('list', { name: 'Workflow steps' });
      expect(
        screen.getByText(
          /The call is archived, so they can no longer be changed/,
        ),
      ).toBeTruthy();
      expect(
        screen.queryByRole('button', { name: 'Configure step' }),
      ).toBeNull();
    });
  });
});
