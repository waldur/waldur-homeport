import { renderWithProviders } from '@/test/harness';
import { openAndSelectOption } from '@/test/select';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EditFieldDialog } from 'waldur-form';
import { proposalProtectedCallsPartialUpdate } from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { useModal } from 'waldur-ui';

import { ProposalFieldsSection } from './ProposalFieldsSection';

const row = (state: string) => ({
  field: 'project_summary',
  state,
  allowed_states: ['required', 'optional', 'hidden'],
  usage: ['applicant_form', 'reviewer_matching', 'export_import'],
});

const callWith = (state: string) =>
  ({
    uuid: 'call-uuid',
    state: 'draft',
    proposal_field_metadata: [row(state)],
  }) as any;

const renderSection = (state: string, props = {}) =>
  renderWithProviders(
    <ProposalFieldsSection
      call={callWith(state)}
      refetch={vi.fn()}
      {...props}
    />,
  );

const openDialog = async (user) => {
  await user.click(screen.getByTestId('edit-field_project_summary'));
  const { openDialog: open } = useModal();
  const [, dialogProps] = vi.mocked(open).mock.lastCall as any;
  renderWithProviders(<EditFieldDialog {...dialogProps} />);
};

const matchingBadge = () => screen.getByText('Automatic reviewer matching');

describe('ProposalFieldsSection', () => {
  it('shows one usage, the consequential one first, and counts the rest', () => {
    renderSection('optional');
    expect(screen.getByText('Automatic reviewer matching')).toBeInTheDocument();
    expect(screen.queryByText('Applicant form')).not.toBeInTheDocument();
    expect(screen.getByText('+2 more')).toBeInTheDocument();
  });

  it('names the hidden usages to the keyboard and screen readers', () => {
    renderSection('optional');
    // A real button named after them, so it takes focus, shows its tooltip
    // there, and says what is hidden.
    const more = screen.getByRole('button', {
      name: 'Applicant form and Export',
    });
    expect(more).toBeEnabled();
    expect(more).toHaveTextContent('+2 more');
    expect(screen.getByText('Applicant form and Export')).toHaveClass(
      'sr-only',
    );
  });

  it('names the contact emails and the mail copies they feed', () => {
    renderWithProviders(
      <ProposalFieldsSection
        call={
          {
            uuid: 'call-uuid',
            state: 'draft',
            proposal_field_metadata: [
              {
                field: 'contact_emails',
                state: 'hidden',
                allowed_states: ['required', 'optional', 'hidden'],
                usage: ['applicant_mail_copies'],
              },
            ],
          } as any
        }
        refetch={vi.fn()}
      />,
    );
    // Its row among the fields, and among the labels.
    expect(screen.getAllByText('Contact emails')).toHaveLength(2);
    expect(
      screen.getByText('Copies of the mail to the applicant'),
    ).toHaveAttribute('data-variant', 'neutral');
    expect(screen.getByTestId('edit-field_contact_emails')).toBeEnabled();
  });

  it('warns only when the field is not asked', () => {
    const { unmount } = renderSection('optional');
    expect(matchingBadge()).toHaveAttribute('data-variant', 'neutral');
    unmount();
    renderSection('hidden');
    expect(matchingBadge()).toHaveAttribute('data-variant', 'warning');
  });

  it('lists every usage in the dialog, warning as Not asked is picked', async () => {
    const user = userEvent.setup();
    renderSection('optional');
    await openDialog(user);
    expect(screen.getByText('Applicant form')).toBeInTheDocument();
    const dialogBadge = () =>
      screen.getAllByText('Automatic reviewer matching').at(-1);
    expect(dialogBadge()).toHaveAttribute('data-variant', 'neutral');

    await openAndSelectOption(user, /^Summary/, 'Not asked');

    expect(dialogBadge()).toHaveAttribute('data-variant', 'warning');
  });

  it('saves the picked state under the field key', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    renderSection('optional');
    await openDialog(user);

    await openAndSelectOption(user, /^Summary/, 'Required');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() =>
      expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'call-uuid' },
        body: { proposal_field_config: { field_project_summary: 'required' } },
      }),
    );
  });

  it('says every format is accepted when the call names none', () => {
    renderSection('optional');
    expect(screen.getByText('Every format')).toBeInTheDocument();
  });

  it('lists the formats the call accepts', () => {
    renderWithProviders(
      <ProposalFieldsSection
        call={{
          ...callWith('optional'),
          proposal_field_config: {
            supporting_documentation_types: ['pdf', 'docx'],
          },
        }}
        refetch={vi.fn()}
      />,
    );
    expect(screen.getByText('PDF, DOCX')).toBeInTheDocument();
  });

  const openFormats = async (user, call = callWith('optional')) => {
    renderWithProviders(
      <ProposalFieldsSection call={call} refetch={vi.fn()} />,
    );
    await user.click(screen.getByTestId('edit-supporting_documentation_types'));
    const { openDialog: open } = useModal();
    const [, dialogProps] = vi.mocked(open).mock.lastCall as any;
    renderWithProviders(<EditFieldDialog {...dialogProps} />);
  };

  it('saves the ticked formats in the field config', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    await openFormats(user);

    // Every format is a checkbox: nothing opens over the dialog's buttons,
    // so the next click after a pick is the one meant for Confirm.
    await user.click(screen.getByRole('checkbox', { name: 'DOCX' }));
    await user.click(screen.getByRole('checkbox', { name: 'PDF' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() =>
      expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'call-uuid' },
        body: {
          proposal_field_config: {
            supporting_documentation_types: ['pdf', 'docx'],
          },
        },
      }),
    );
  });

  it('names the formats group after its row', async () => {
    const user = userEvent.setup();
    await openFormats(user);
    expect(
      screen.getByRole('group', { name: 'Supporting documentation formats' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('keeps the saved formats once the call has proposals', async () => {
    const user = userEvent.setup();
    await openFormats(user, {
      ...callWith('optional'),
      has_proposals: true,
      proposal_field_config: { supporting_documentation_types: ['pdf'] },
    });
    expect(
      screen.getByText(
        'This call has proposals: formats can be added but not removed.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'PDF' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'PNG' })).toBeEnabled();
  });

  it('shows every format ticked when a call with proposals accepts them all', async () => {
    const user = userEvent.setup();
    await openFormats(user, { ...callWith('optional'), has_proposals: true });
    const boxes = within(
      screen.getByRole('group', { name: 'Supporting documentation formats' }),
    ).getAllByRole('checkbox');
    expect(boxes).toHaveLength(6);
    boxes.forEach((box) => {
      expect(box).toBeChecked();
      expect(box).toBeDisabled();
    });
    expect(
      screen.getByText(
        'This call has proposals and accepts every format: the formats can no longer be restricted.',
      ),
    ).toBeInTheDocument();
  });

  it('says next to the boxes that none ticked accepts every format', async () => {
    const user = userEvent.setup();
    await openFormats(user);
    const note = 'None ticked: every format is accepted.';
    expect(screen.getByText(note)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'PDF' }));
    expect(screen.queryByText(note)).not.toBeInTheDocument();
  });

  it("shows the server's refusal of the formats as it wrote it", async () => {
    const user = userEvent.setup();
    const message =
      'This call already has proposals, which may hold documents in the formats you removed.';
    vi.mocked(proposalProtectedCallsPartialUpdate).mockRejectedValue({
      status: 400,
      statusText: 'Bad Request',
      proposal_field_config: [message],
    });
    const { showError, showErrorResponse } = useNotify();
    await openFormats(user);
    await user.click(screen.getByRole('checkbox', { name: 'PDF' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() =>
      expect(showError).toHaveBeenCalledWith(
        `Unable to update Project details fields. ${message}`,
      ),
    );
    expect(showErrorResponse).not.toHaveBeenCalled();
    // Under the field in the dialog too.
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  describe('the minimum number of supporting documents', () => {
    const EDIT = 'edit-minimum_supporting_documents';
    const callAsking = (state: string, overrides = {}) =>
      ({
        ...callWith('optional'),
        proposal_field_metadata: [
          { ...row(state), field: 'supporting_documentation' },
        ],
        proposal_field_config: { minimum_supporting_documents: 2 },
        ...overrides,
      }) as any;
    const renderCall = (call) =>
      renderWithProviders(
        <ProposalFieldsSection call={call} refetch={vi.fn()} />,
      );
    const setMinimum = async (user, value: string) => {
      await user.click(screen.getByTestId(EDIT));
      const [, dialogProps] = vi.mocked(useModal().openDialog).mock
        .lastCall as any;
      renderWithProviders(<EditFieldDialog {...dialogProps} />);
      const input = screen.getByRole('spinbutton');
      await user.clear(input);
      await user.type(input, value);
    };

    it('is offered only while documents are required', () => {
      for (const state of ['optional', 'hidden']) {
        const { unmount } = renderCall(callAsking(state));
        expect(screen.queryByTestId(EDIT)).not.toBeInTheDocument();
        unmount();
      }
      renderCall(callAsking('required'));
      expect(screen.getByTestId(EDIT)).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
    });

    it('saves the number', async () => {
      const user = userEvent.setup();
      vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
        data: {},
      } as any);
      renderCall(callAsking('required'));
      await setMinimum(user, '3');
      await user.click(screen.getByRole('button', { name: 'Confirm' }));

      await waitFor(() =>
        expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalled(),
      );
      const { body } = vi.mocked(proposalProtectedCallsPartialUpdate).mock
        .lastCall[0];
      expect(
        Number(body.proposal_field_config.minimum_supporting_documents),
      ).toBe(3);
    });

    it('refuses less than one document', async () => {
      const user = userEvent.setup();
      renderCall(callAsking('required'));
      await setMinimum(user, '0');
      expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    });

    it("shows the server's refusal to raise it on a call with proposals", async () => {
      const user = userEvent.setup();
      const message =
        'Cannot raise the minimum number of supporting documents from 2 to 3.';
      vi.mocked(proposalProtectedCallsPartialUpdate).mockRejectedValue({
        status: 400,
        proposal_field_config: [message],
      });
      renderCall(callAsking('required', { has_proposals: true }));
      await setMinimum(user, '3');
      await user.click(screen.getByRole('button', { name: 'Confirm' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(message);
    });
  });

  describe('the page limit of supporting documents', () => {
    const callWithLimit = (limit: number | null, overrides = {}) => ({
      ...callWith('optional'),
      proposal_field_config: {
        supporting_documentation_types: ['pdf'],
        supporting_documents_max_pdf_pages: limit,
      },
      ...overrides,
    });

    const openLimit = async (user, call) => {
      vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
        data: {},
      } as any);
      renderWithProviders(
        <ProposalFieldsSection call={call} refetch={vi.fn()} />,
      );
      await user.click(
        screen.getByTestId('edit-supporting_documents_max_pdf_pages'),
      );
      const { openDialog: open } = useModal();
      const [, dialogProps] = vi.mocked(open).mock.lastCall as any;
      renderWithProviders(<EditFieldDialog {...dialogProps} />);
      return screen.getByRole('spinbutton');
    };

    const savedLimit = () =>
      vi.mocked(proposalProtectedCallsPartialUpdate).mock.lastCall[0].body
        .proposal_field_config;

    it('shows the limit, or that there is none', () => {
      const { unmount } = renderWithProviders(
        <ProposalFieldsSection
          call={callWithLimit(10) as any}
          refetch={vi.fn()}
        />,
      );
      expect(screen.getByText('10')).toBeInTheDocument();
      unmount();
      renderSection('optional');
      expect(screen.getByText('No limit')).toBeInTheDocument();
    });

    it('can be lowered on an active call that has proposals', async () => {
      const user = userEvent.setup();
      const input = await openLimit(
        user,
        callWithLimit(12, { state: 'active', has_proposals: true }),
      );
      await user.clear(input);
      await user.type(input, '10');
      await user.click(screen.getByRole('button', { name: 'Confirm' }));
      await waitFor(() =>
        expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalled(),
      );
      expect(Number(savedLimit().supporting_documents_max_pdf_pages)).toBe(10);
    });

    it('is removed by clearing it', async () => {
      const user = userEvent.setup();
      const input = await openLimit(user, callWithLimit(12));
      await user.clear(input);
      await user.click(screen.getByRole('button', { name: 'Confirm' }));
      await waitFor(() =>
        expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalled(),
      );
      expect(savedLimit()).toEqual({
        supporting_documents_max_pdf_pages: null,
      });
    });

    it('takes only a whole number of pages', async () => {
      const user = userEvent.setup();
      const input = await openLimit(user, callWithLimit(null));
      const confirm = screen.getByRole('button', { name: 'Confirm' });
      await user.type(input, '0');
      await user.tab();
      expect(input).toHaveValue(0);
      expect(confirm).toBeDisabled();
      await user.clear(input);
      await user.type(input, '2.5');
      expect(confirm).toBeDisabled();
      await user.clear(input);
      await user.type(input, '2');
      expect(confirm).toBeEnabled();
    });
  });

  it('disables the edit button on a read-only call and says why', () => {
    renderSection('optional', { isReadOnly: true });
    const edit = screen.getByTestId('edit-field_project_summary');
    expect(edit).toBeDisabled();
    expect(edit).toHaveAccessibleDescription(
      'You do not have permission to edit this call.',
    );
  });

  const labelledCall = {
    ...callWith('optional'),
    has_proposals: true,
    proposal_field_config: { labels: { name: 'Proposal title' } },
  };

  const openLabel = async (user, field: string) => {
    renderWithProviders(
      <ProposalFieldsSection call={labelledCall} refetch={vi.fn()} />,
    );
    await user.click(screen.getByTestId(`edit-labels.${field}`));
    const { openDialog: open } = useModal();
    const [, dialogProps] = vi.mocked(open).mock.lastCall as any;
    renderWithProviders(<EditFieldDialog {...dialogProps} />);
  };

  it("shows the call's own labels, and the default for the rest", () => {
    renderWithProviders(
      <ProposalFieldsSection call={labelledCall} refetch={vi.fn()} />,
    );
    expect(screen.getByText('Proposal title')).toBeInTheDocument();
    expect(screen.getAllByText('Default')).toHaveLength(6);
  });

  it('saves only the label edited', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    await openLabel(user, 'panel');
    await user.type(screen.getByRole('textbox'), 'Domain Panel');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() =>
      expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'call-uuid' },
        body: { proposal_field_config: { labels: { panel: 'Domain Panel' } } },
      }),
    );
  });

  it('clears a label back to the default', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    await openLabel(user, 'name');
    await user.clear(screen.getByRole('textbox'));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() =>
      expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'call-uuid' },
        body: { proposal_field_config: { labels: { name: '' } } },
      }),
    );
  });
});
