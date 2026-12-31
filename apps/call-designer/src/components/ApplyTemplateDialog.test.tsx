import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callTemplatesList,
  callTemplatesWorkflowDescriptionRetrieve,
  proposalProtectedCallsApplyTemplate,
  proposalProtectedCallsWorkflowStepKindsList,
} from 'waldur-js-client';
import { callWorkflowStepsKey, mailTypesKey } from 'waldur-proposals';
import { useModal } from 'waldur-ui';

import { ApplyTemplateDialog } from './ApplyTemplateDialog';

const TEMPLATES = [
  { uuid: 'fast', name: 'Fast Lane', steps: [] },
  {
    uuid: 'regular',
    name: 'Regular Access',
    steps: [
      { name: 'Panel meeting', kind: 'decision', order: 0, is_enabled: true },
    ],
  },
];

const applied = (extra: object = {}) =>
  ({
    data: {
      template_name: 'Regular Access',
      evaluation_start_changed: false,
      settings: [],
      panels: [],
      warnings: [],
      ...extra,
    },
  }) as any;

let queryClient: QueryClient;

const renderDialog = () => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <QueryClientProvider client={queryClient}>
      <ApplyTemplateDialog
        resolve={{ call: { uuid: 'autumn', name: 'Autumn call' } }}
      />
    </QueryClientProvider>,
  );
};

const choose = async (name: string) => {
  await userEvent.click(await screen.findByRole('combobox'));
  await userEvent.click(await screen.findByRole('option', { name }));
};

const replaceButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Replace workflow' });

describe('ApplyTemplateDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(callTemplatesList).mockResolvedValue({
      data: TEMPLATES,
      response: { headers: new Headers({ 'x-result-count': '2' }) },
    } as any);
    vi.mocked(callTemplatesWorkflowDescriptionRetrieve).mockResolvedValue({
      data: { steps: [] },
    } as any);
    vi.mocked(proposalProtectedCallsWorkflowStepKindsList).mockResolvedValue({
      data: [],
    } as any);
  });

  it('applies the chosen template and reads the workflow again', async () => {
    vi.mocked(proposalProtectedCallsApplyTemplate).mockResolvedValue(applied());
    renderDialog();
    await choose('Regular Access');
    expect(screen.getByText('Panel meeting')).toBeTruthy();
    await userEvent.click(replaceButton());

    await waitFor(() => expect(useModal().closeDialog).toHaveBeenCalled());
    expect(proposalProtectedCallsApplyTemplate).toHaveBeenCalledWith({
      path: { uuid: 'autumn' },
      body: { template: 'regular', set_evaluation_start: false },
    });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [callWorkflowStepsKey('autumn')[0]],
    });
    // A template brings the wording its steps have of their mail.
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: mailTypesKey('autumn'),
    });
  });

  it('asks to change the evaluation start when the template needs it', async () => {
    vi.mocked(proposalProtectedCallsApplyTemplate)
      .mockRejectedValueOnce({
        response: { status: 400 },
        data: { set_evaluation_start: ['Agree to change it.'] },
      })
      .mockResolvedValueOnce(applied({ evaluation_start_changed: true }));
    renderDialog();
    await choose('Regular Access');
    await userEvent.click(replaceButton());

    const agree = await screen.findByRole('checkbox');
    expect(screen.getByText('Agree to change it.')).toBeTruthy();
    expect(replaceButton().disabled).toBe(true);
    await userEvent.click(agree);
    await userEvent.click(replaceButton());

    expect(
      await screen.findByText(/now starts evaluation at the round's cut-off/),
    ).toBeTruthy();
    expect(
      vi.mocked(proposalProtectedCallsApplyTemplate).mock.lastCall[0].body,
    ).toEqual({ template: 'regular', set_evaluation_start: true });
  });

  it('says why the template is refused after agreeing too', async () => {
    vi.mocked(proposalProtectedCallsApplyTemplate)
      .mockRejectedValueOnce({
        response: { status: 400 },
        data: { set_evaluation_start: ['Agree to change it.'] },
      })
      .mockRejectedValueOnce(new Error('The call is active.'));
    renderDialog();
    await choose('Regular Access');
    await userEvent.click(replaceButton());
    await userEvent.click(await screen.findByRole('checkbox'));
    expect(screen.queryByText('The workflow was not replaced.')).toBeNull();
    await userEvent.click(replaceButton());
    expect(await screen.findByText('The call is active.')).toBeTruthy();
    // Still agreed, to try again.
    expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(true);
  });

  it('asks only about the template that was refused', async () => {
    vi.mocked(proposalProtectedCallsApplyTemplate).mockRejectedValue({
      response: { status: 400 },
      data: { set_evaluation_start: ['Agree to change it.'] },
    });
    renderDialog();
    await choose('Regular Access');
    await userEvent.click(replaceButton());
    await userEvent.click(await screen.findByRole('checkbox'));
    await choose('Fast Lane');
    expect(screen.queryByRole('checkbox')).toBeNull();
    await userEvent.click(replaceButton());
    await waitFor(() =>
      expect(
        vi.mocked(proposalProtectedCallsApplyTemplate).mock.lastCall[0].body,
      ).toEqual({ template: 'fast', set_evaluation_start: false }),
    );
  });

  it('keeps the warnings open to be read', async () => {
    vi.mocked(proposalProtectedCallsApplyTemplate).mockResolvedValue(
      applied({ warnings: ["Round 1 had its own due date for 'Review'."] }),
    );
    renderDialog();
    await choose('Regular Access');
    await userEvent.click(replaceButton());
    expect(
      await screen.findByText(/Round 1 had its own due date/),
    ).toBeTruthy();
    expect(useModal().closeDialog).not.toHaveBeenCalled();
  });

  it('says so when the template is refused, and stays open', async () => {
    vi.mocked(proposalProtectedCallsApplyTemplate).mockRejectedValue(
      new Error('The call already has proposals.'),
    );
    renderDialog();
    await choose('Regular Access');
    await userEvent.click(replaceButton());
    expect(
      await screen.findByText('The workflow was not replaced.'),
    ).toBeTruthy();
    expect(screen.getByText('The call already has proposals.')).toBeTruthy();
    expect(useModal().closeDialog).not.toHaveBeenCalled();
  });
});
