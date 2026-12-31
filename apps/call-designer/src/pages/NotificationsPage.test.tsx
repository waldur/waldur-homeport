import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callWorkflowStepNotificationRulesDestroy,
  callWorkflowStepNotificationRulesList,
  proposalProtectedCallsNotificationMailTypesList,
  proposalProtectedCallsNotificationSettingsList,
  proposalProtectedCallsNotificationSettingsSet,
  proposalProtectedCallsWorkflowCheckRetrieve,
  proposalProtectedCallsWorkflowDescriptionRetrieve,
  rolesList,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { useModal } from 'waldur-ui';

import { OtherMailDialog } from '../components/OtherMail';
import { StepMailDialog } from '../components/StepMailDialog';
import { EditableCall } from '../queries';
import { replace } from '../router';

import { NotificationsPage } from './NotificationsPage';

const CALL = {
  uuid: 'autumn',
  name: 'Autumn call',
  state: 'active',
} as EditableCall;

const page = (data: unknown[], link = '') =>
  ({ data, response: { headers: new Headers({ link }) } }) as any;

const wordedBy = (step: string, step_name: string, enabled = true) => ({
  step,
  step_name,
  enabled,
});

const rule = (
  uuid: string,
  step: string,
  trigger: string,
  recipient: string,
  extra: object = {},
) => ({
  uuid,
  step,
  trigger,
  recipient,
  days_before: null,
  is_enabled: true,
  notified_proposal_roles: [],
  proposal_role: null,
  proposal_role_name: null,
  ...extra,
});

const RULES = [
  rule('check-done', 'check', 'step_completed', 'applicant'),
  rule('check-late', 'check', 'step_expired', 'call_managers', {
    is_enabled: false,
  }),
  rule('decision-late', 'decision', 'step_expired', 'call_managers'),
  rule('decision-start', 'decision', 'step_started', 'responsible_role'),
  rule('final-start', 'final', 'step_started', 'offering_teams'),
];

const describeStep = (key: string, name: string, extra: object = {}) => ({
  key,
  name,
  phase: 'evaluation',
  enabled: true,
  applicant: { visible: true },
  // The description has the call's rules too, as the matrix reads them.
  notifications: RULES.filter((one) => one.step === key).map((one) => ({
    trigger: one.trigger,
    recipient: one.recipient,
    days_before: one.days_before,
    enabled: one.is_enabled,
    actors: [],
    variant: one.recipient === 'applicant' ? 'applicant' : 'call_team',
    proposal_role: null,
    customised: false,
    step_customised: false,
  })),
  ...extra,
});

const STEPS = [
  describeStep('check', 'Administrative check'),
  describeStep('decision', 'Allocation decision', {
    applicant: { visible: false },
  }),
  describeStep('quiet', 'Quiet step'),
  describeStep('final', 'Report approval', { phase: 'closing' }),
];

const finding = (extra: object) => ({
  code: 'applicant_not_notified',
  title: 'Nobody is told',
  severity: 'info',
  step: 'decision',
  step_name: 'Allocation decision',
  field: 'notification_rules',
  message: 'No rule tells the applicant team.',
  because: [],
  form: null,
  form_uuid: null,
  question: null,
  question_uuid: null,
  ...extra,
});

const mockFindings = (...findings: object[]) =>
  vi
    .mocked(proposalProtectedCallsWorkflowCheckRetrieve)
    .mockResolvedValue({ data: { findings } } as any);

const otherMail = (event: string, mail_types: string[]) => ({
  task: event,
  event,
  audience: ['applicant'],
  mail_types,
  customised: false,
  switched_off: [],
});

const OTHER_MAIL = [
  otherMail('proposal_submitted', ['proposal_submitted']),
  otherMail('changes_submitted', ['workflow_step_event:call_team']),
  otherMail('offering_team_digest', []),
];

const SETTINGS = [
  {
    mail_type: 'proposal_submitted',
    is_enabled: true,
    enabled_by_portal: true,
  },
];

// As the app caches: what was read lately is not read again by itself.
const newClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });

const renderPage = (stepKey?: string, call = CALL, client = newClient()) =>
  render(
    <QueryClientProvider client={client}>
      <Provider store={createTablesStore()}>
        <NotificationsPage call={call} stepKey={stepKey} />
      </Provider>
    </QueryClientProvider>,
  );

/** A step's row, open or not. */
const rowOf = (step: string) =>
  screen.findByRole('row', { name: new RegExp(`^(Expand|Collapse) ${step}`) });

/** A rule of the step shown, by its event. */
const ruleOf = (event: string) =>
  screen.findByRole('row', { name: new RegExp(`^${event}`) });

const menuOf = (row: HTMLElement) =>
  within(row).getByRole('button', { name: 'Actions' });

const pick = async (button: HTMLElement, item: string) => {
  await userEvent.click(button);
  await userEvent.click(await screen.findByRole('menuitem', { name: item }));
};

const opened = () => {
  const [component, { resolve }] = vi.mocked(useModal().openDialog).mock
    .lastCall as any;
  expect(component).toBe(StepMailDialog);
  return resolve;
};

describe('Notifications page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(callWorkflowStepNotificationRulesList).mockResolvedValue(
      page(RULES),
    );
    vi.mocked(
      proposalProtectedCallsWorkflowDescriptionRetrieve,
    ).mockResolvedValue({
      data: { steps: STEPS, notifications: { always_sent: OTHER_MAIL } },
    } as any);
    vi.mocked(proposalProtectedCallsNotificationSettingsList).mockResolvedValue(
      {
        data: SETTINGS,
      } as any,
    );
    vi.mocked(
      proposalProtectedCallsNotificationMailTypesList,
    ).mockResolvedValue({
      data: [
        { key: 'proposal_submitted' },
        { key: 'workflow_step_event:call_team' },
      ],
    } as any);
    mockFindings();
    // The test setup mocks window.location, which the History API leaves
    // alone: move it with each history entry, as a browser would.
    vi.spyOn(window.history, 'replaceState').mockImplementation(
      (_state, _title, url) => {
        window.location.href = new URL(String(url), 'http://localhost/').href;
      },
    );
    replace('/');
  });

  afterEach(() => {
    delete (Element.prototype as any).scrollIntoView;
  });

  it('counts the rules of each step of a phase and names whom they mail', async () => {
    renderPage();
    const check = await rowOf('Administrative check');
    // Both rules count; one switched off mails nobody.
    expect(within(check).getByText('2')).toBeTruthy();
    expect(within(check).getByText('Applicant')).toBeTruthy();
    expect(within(check).queryByText(/Call managers/)).toBeNull();
    const decision = await rowOf('Allocation decision');
    expect(
      within(decision).getByText('Whoever completes the step, Call managers'),
    ).toBeTruthy();
    expect(within(decision).getByText('Hidden from applicants')).toBeTruthy();
    expect(screen.queryByText('Report approval')).toBeNull();

    await userEvent.click(screen.getByRole('tab', { name: /^Final report/ }));
    expect(await rowOf('Report approval')).toBeTruthy();
    expect(screen.queryByText('Administrative check')).toBeNull();
  });

  it('reads every page of the rules', async () => {
    const [first, ...rest] = RULES;
    vi.mocked(callWorkflowStepNotificationRulesList).mockImplementation(
      ({ query }: any) =>
        Promise.resolve(
          query.page === 1
            ? page([first], '<https://api/?page=2>; rel="next"')
            : page(rest),
        ) as any,
    );
    renderPage();
    expect(
      within(await rowOf('Administrative check')).getByText('2'),
    ).toBeTruthy();
    expect(
      vi
        .mocked(callWorkflowStepNotificationRulesList)
        .mock.calls.map(([{ query }]) => [query.call_uuid, query.page]),
    ).toEqual([
      ['autumn', 1],
      ['autumn', 2],
    ]);
  });

  it('opens on the step it is given, in its phase, and brings it into view', async () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolled.push(this);
    };
    renderPage('final');
    expect(
      within(await ruleOf('Step started')).getByText('Offering teams'),
    ).toBeTruthy();
    expect(scrolled.map((element) => element.textContent)).toEqual([
      'Report approval',
    ]);
  });

  it('names the proposal roles a rule tells of the applicant team', async () => {
    vi.mocked(callWorkflowStepNotificationRulesList).mockResolvedValue(
      page([
        rule('some', 'answer', 'step_started', 'applicant', {
          notified_proposal_roles: ['PROPOSAL.MANAGER'],
        }),
        rule('all', 'answer', 'step_expired', 'responsible_role'),
        rule('others', 'answer', 'step_completed', 'call_managers'),
      ]),
    );
    vi.mocked(
      proposalProtectedCallsWorkflowDescriptionRetrieve,
    ).mockResolvedValue({
      data: {
        steps: [describeStep('answer', 'Response', { completer: 'applicant' })],
        notifications: { always_sent: [] },
      },
    } as any);
    vi.mocked(rolesList).mockResolvedValue({
      data: [{ name: 'PROPOSAL.MANAGER', description: 'Lead applicant' }],
    } as any);
    renderPage('answer');
    expect(await screen.findByText('Applicant (Lead applicant)')).toBeTruthy();
    expect(
      within(await ruleOf('Step expired')).getByText(
        'Whoever completes the step (All team roles)',
      ),
    ).toBeTruthy();
    expect(
      within(await ruleOf('Step completed')).getByText('Call managers'),
    ).toBeTruthy();
  });

  it('opens a rule on its preview and on its settings', async () => {
    renderPage('check');
    await pick(menuOf(await ruleOf('Step completed')), 'See the mail');
    expect(opened()).toEqual({
      callUuid: 'autumn',
      stepKey: 'check',
      stepName: 'Administrative check',
      rule: 'check-done',
      page: 'preview',
      canEdit: true,
    });
    await pick(menuOf(await ruleOf('Step expired')), 'Edit the rule');
    expect(opened()).toMatchObject({ rule: 'check-late', page: 'rule' });
  });

  it('adds a rule to any step, one without rules too', async () => {
    renderPage('quiet');
    const quiet = await rowOf('Quiet step');
    expect(
      screen.getByText('No rules: nobody is mailed about this step.'),
    ).toBeTruthy();
    await pick(menuOf(quiet), 'Add rule');
    expect(opened()).toEqual({
      callUuid: 'autumn',
      stepKey: 'quiet',
      stepName: 'Quiet step',
      adding: true,
      canEdit: true,
    });
  });

  it('counts the rules again once one is deleted', async () => {
    vi.mocked(callWorkflowStepNotificationRulesDestroy).mockResolvedValue(
      {} as any,
    );
    renderPage('check');
    const done = await ruleOf('Step completed');
    vi.mocked(callWorkflowStepNotificationRulesList).mockResolvedValue(
      page(RULES.slice(1)),
    );
    await pick(menuOf(done), 'Delete');
    await waitFor(async () =>
      expect(
        within(await rowOf('Administrative check')).getByText('1'),
      ).toBeTruthy(),
    );
    expect(callWorkflowStepNotificationRulesDestroy).toHaveBeenCalledWith({
      path: { uuid: 'check-done' },
    });
  });

  it('shows the rules as they are now when one cannot be deleted', async () => {
    vi.mocked(callWorkflowStepNotificationRulesDestroy).mockRejectedValue(
      new Error('404'),
    );
    renderPage('check');
    const done = await ruleOf('Step completed');
    // Someone else deleted it since the page was read.
    vi.mocked(callWorkflowStepNotificationRulesList).mockResolvedValue(
      page(RULES.slice(1)),
    );
    await pick(menuOf(done), 'Delete');
    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /^Step completed/ })).toBeNull(),
    );
    expect(await ruleOf('Step expired')).toBeTruthy();
  });

  it('reads the rules again each time it opens', async () => {
    const client = newClient();
    const { unmount } = renderPage(undefined, CALL, client);
    expect(within(await rowOf('Quiet step')).getByText('0')).toBeTruthy();
    unmount();

    // The step got its rules on another page, as with a call template.
    vi.mocked(callWorkflowStepNotificationRulesList).mockResolvedValue(
      page([
        ...RULES,
        rule('quiet-start', 'quiet', 'step_started', 'call_managers'),
      ]),
    );
    renderPage(undefined, CALL, client);
    const quiet = await rowOf('Quiet step');
    expect(await within(quiet).findByText('Call managers')).toBeTruthy();
  });

  it('marks a step as badly as the worst of its findings', async () => {
    mockFindings(
      finding({ title: 'Reaches nobody', severity: 'warning' }),
      finding({ title: 'Reaches nobody', severity: 'error' }),
      finding({ title: 'Reaches nobody', severity: 'info' }),
    );
    renderPage();
    const badge = within(await rowOf('Allocation decision')).getByText(
      'Reaches nobody',
    );
    expect(badge.getAttribute('data-variant')).toBe('danger');
  });

  it('shows what the check found in the rules, and nothing else of it', async () => {
    mockFindings(
      finding({}),
      finding({ step: 'check', title: 'Too long', field: 'duration_in_days' }),
    );
    renderPage('decision');
    expect(await screen.findByText('Notifications: 1 note.')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Open checks' }).getAttribute('href'),
    ).toContain('/checks/?call=autumn');
    expect(
      within(await rowOf('Allocation decision')).getByText('Nobody is told'),
    ).toBeTruthy();
    expect(screen.getByText('No rule tells the applicant team.')).toBeTruthy();
    expect(screen.queryByText('Too long')).toBeNull();
  });

  it('shows the rules without the check when it fails', async () => {
    vi.mocked(proposalProtectedCallsWorkflowCheckRetrieve).mockRejectedValue(
      new Error('502'),
    );
    renderPage();
    expect(await rowOf('Administrative check')).toBeTruthy();
    expect(screen.queryByText(/^Notifications: /)).toBeNull();
  });

  it('says so when the rules cannot be read, and tries again', async () => {
    vi.mocked(callWorkflowStepNotificationRulesList).mockRejectedValueOnce(
      new Error('502'),
    );
    renderPage();
    expect(
      await screen.findByText('Could not load the notifications'),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(await rowOf('Administrative check')).toBeTruthy();
  });

  it('sets the same rules against the audiences the phase mails', async () => {
    renderPage('check');
    await ruleOf('Step completed');
    await userEvent.click(screen.getByRole('radio', { name: 'Matrix' }));
    const matrix = await screen.findByTestId('notification-rules');
    expect(
      within(matrix)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual([
      'Step',
      'Event',
      'Applicant',
      'Whoever completes the step',
      'Call managers',
    ]);
    expect(within(matrix).getByText('Mail (disabled)')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export/ })).toBeTruthy();

    await userEvent.click(
      within(
        within(matrix).getByRole('row', { name: /Step completed/ }),
      ).getByRole('button', { name: 'Open the mail' }),
    );
    expect(opened()).toMatchObject({
      stepKey: 'check',
      stepName: 'Administrative check',
      mail: { trigger: 'step_completed', recipient: 'applicant' },
    });

    // Back in the list, the step is still open.
    await userEvent.click(screen.getByRole('radio', { name: 'By step' }));
    expect(await ruleOf('Step completed')).toBeTruthy();
  });

  it('only shows the mail of an archived call', async () => {
    renderPage('check', { ...CALL, state: 'archived' });
    const done = await ruleOf('Step completed');
    expect(
      within(await rowOf('Administrative check')).queryByRole('button', {
        name: 'Actions',
      }),
    ).toBeNull();
    await userEvent.click(menuOf(done));
    expect(
      (await screen.findAllByRole('menuitem')).map((item) => item.textContent),
    ).toEqual(['See the mail']);
    await userEvent.click(
      screen.getByRole('menuitem', { name: 'See the mail' }),
    );
    expect(opened()).toMatchObject({ rule: 'check-done', canEdit: false });
  });

  describe('Other mail', () => {
    const openTab = async () =>
      userEvent.click(await screen.findByRole('tab', { name: 'Other mail' }));
    const lastOpened = () => {
      const [component, { resolve }] = vi.mocked(useModal().openDialog).mock
        .lastCall as any;
      expect(component).toBe(OtherMailDialog);
      return resolve;
    };

    it('switches off a mail sent without a rule', async () => {
      vi.mocked(
        proposalProtectedCallsNotificationSettingsSet,
      ).mockResolvedValue({ data: {} } as any);
      renderPage();
      await openTab();
      expect(window.location.search).toBe('?tab=other');
      await userEvent.click(
        await screen.findByRole('checkbox', {
          name: 'Send: Proposal submitted',
        }),
      );
      expect(
        proposalProtectedCallsNotificationSettingsSet,
      ).toHaveBeenCalledWith({
        path: { uuid: 'autumn' },
        body: { mail_type: 'proposal_submitted', is_enabled: false },
      });
      // Of the others, one tells of the steps and one covers several calls.
      expect(screen.getAllByText('Always')).toHaveLength(2);
    });

    it('opens each mail, whoever words it', async () => {
      renderPage();
      await openTab();
      const see = async (row: RegExp) =>
        userEvent.click(
          within(await screen.findByRole('row', { name: row })).getByRole(
            'button',
            { name: 'Mail' },
          ),
        );
      await see(/^Changes submitted/);
      expect(lastOpened()).toEqual({
        callUuid: 'autumn',
        canEdit: true,
        title: 'Changes submitted',
        target: {
          event: 'changes_submitted',
          mailType: 'workflow_step_event',
          variant: 'call_team',
        },
      });
      await see(/digest/i);
      expect(lastOpened().target).toEqual({ event: 'offering_team_digest' });
    });

    it.each([
      [
        'the mail types',
        () =>
          vi
            .mocked(proposalProtectedCallsNotificationMailTypesList)
            .mockRejectedValue(new Error('502')),
      ],
      [
        'the switches',
        () =>
          vi
            .mocked(proposalProtectedCallsNotificationSettingsList)
            .mockRejectedValue(new Error('502')),
      ],
    ])('does not ask for %s without end when it fails', async (_, fail) => {
      const read = fail();
      renderPage();
      await openTab();
      expect(
        await screen.findByRole('row', { name: /^Proposal submitted/ }),
      ).toBeTruthy();
      await new Promise((resolve) => setTimeout(resolve, 200));
      // Once for the page, once more for the table on it.
      expect(read.mock.calls.length).toBeLessThanOrEqual(3);
    });

    it('keeps the step mail as it was left', async () => {
      renderPage();
      await userEvent.click(
        within(await rowOf('Administrative check')).getAllByRole('button')[0],
      );
      expect(await ruleOf('Step completed')).toBeTruthy();
      await openTab();
      await userEvent.click(screen.getByRole('tab', { name: 'Step mail' }));
      expect(await ruleOf('Step completed')).toBeTruthy();
    });

    it('is only read on an archived call', async () => {
      renderPage(undefined, { ...CALL, state: 'archived' });
      await openTab();
      expect(
        await screen.findByRole('checkbox', {
          name: 'Send: Proposal submitted',
        }),
      ).toHaveProperty('disabled', true);
    });
  });

  describe('Shared wording', () => {
    const mockMailTypes = (...types: object[]) =>
      vi
        .mocked(proposalProtectedCallsNotificationMailTypesList)
        .mockResolvedValue({ data: types } as any);

    const row = (name: string) =>
      screen.findByRole('row', { name: new RegExp(`^${name}`) });

    const openedMail = () => {
      const [component, { resolve }] = vi.mocked(useModal().openDialog).mock
        .lastCall as any;
      expect(component).toBe(OtherMailDialog);
      return resolve;
    };

    it('says who sends each of the two mails and who words it', async () => {
      mockMailTypes(
        {
          key: 'workflow_step_event:applicant',
          override: null,
          step_overrides: [],
        },
        {
          key: 'workflow_step_event:call_team',
          override: { enabled: true },
          step_overrides: [
            wordedBy('decision', 'Allocation decision'),
            // Kept but switched off: the call's wording is sent.
            wordedBy('check', 'Administrative check', false),
          ],
        },
      );
      renderPage();
      const applicant = await row('To the applicant');
      expect(within(applicant).getByText('1 rule')).toBeTruthy();
      expect(within(applicant).getByText('Default')).toBeTruthy();

      const team = await row('To the call team');
      // The rule switched off sends nothing.
      expect(within(team).getByText('3 rules of 2 steps')).toBeTruthy();
      expect(within(team).getByText('Customized')).toBeTruthy();
      expect(
        within(team).queryByRole('button', { name: 'Administrative check' }),
      ).toBeNull();
      await userEvent.click(
        within(team).getByRole('button', { name: 'Allocation decision' }),
      );
      // As its first rule in use sends it.
      expect(openedMail()).toEqual({
        callUuid: 'autumn',
        canEdit: true,
        page: 'wording',
        title: 'Allocation decision: To the call team and evaluators',
        target: {
          step: 'decision',
          stepName: 'Allocation decision',
          trigger: 'step_expired',
          recipient: 'call_managers',
          daysBefore: null,
          mailType: 'workflow_step_event',
          variant: 'call_team',
        },
      });
    });

    it("leads to a step's wording that no rule of it sends", async () => {
      mockMailTypes({
        key: 'workflow_step_event:applicant',
        override: null,
        step_overrides: [wordedBy('quiet', 'Quiet step')],
      });
      renderPage();
      await userEvent.click(
        within(await row('To the applicant')).getByRole('button', {
          name: 'Quiet step',
        }),
      );
      expect(openedMail()).toMatchObject({
        page: 'wording',
        target: {
          step: 'quiet',
          trigger: 'step_started',
          recipient: 'applicant',
        },
      });
    });

    it('is read again on every return, and kept when that fails', async () => {
      const mail = (enabled: boolean) => ({
        key: 'workflow_step_event:applicant',
        override: { enabled },
        step_overrides: [],
      });
      const comeBack = () => fireEvent(window, new Event('visibilitychange'));
      mockMailTypes(mail(false));
      renderPage();
      expect(
        within(await row('To the applicant')).getByText('Default'),
      ).toBeTruthy();

      mockMailTypes(mail(true));
      comeBack();
      expect(
        await within(await row('To the applicant')).findByText('Customized'),
      ).toBeTruthy();

      const read = vi
        .mocked(proposalProtectedCallsNotificationMailTypesList)
        .mockRejectedValue(new Error('502'));
      const before = read.mock.calls.length;
      comeBack();
      await waitFor(() =>
        expect(read.mock.calls.length).toBeGreaterThan(before),
      );
      expect(
        within(await row('To the applicant')).getByText('Customized'),
      ).toBeTruthy();
      expect(
        screen.queryByText("Unable to load the call's wording."),
      ).toBeNull();
    });

    it('says so when it cannot be read at all', async () => {
      vi.mocked(
        proposalProtectedCallsNotificationMailTypesList,
      ).mockRejectedValue(new Error('502'));
      renderPage();
      expect(
        await screen.findByText("Unable to load the call's wording."),
      ).toBeTruthy();
    });

    it.each([
      ['words it', CALL, /^Change the wording/, 'wording'],
      [
        'only shows it on an archived call',
        { ...CALL, state: 'archived' } as EditableCall,
        /^Mail: /,
        'preview',
      ],
    ])('%s', async (_, call, name, openedOn) => {
      mockMailTypes({ key: 'workflow_step_event:applicant' });
      renderPage(undefined, call);
      await userEvent.click(
        within(await row('To the applicant')).getByRole('button', { name }),
      );
      expect(openedMail()).toMatchObject({
        target: { mailType: 'workflow_step_event', variant: 'applicant' },
        page: openedOn,
        canEdit: call.state !== 'archived',
      });
    });
  });
});
