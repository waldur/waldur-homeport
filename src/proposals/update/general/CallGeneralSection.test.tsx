import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProtectedCallsPartialUpdate } from 'waldur-js-client';

import { EditFieldDialog } from '@/form/EditFieldDialog';
import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { CallGeneralSection } from './CallGeneralSection';

vi.mock('./CallLogoSection', () => ({ CallLogoSection: () => null }));

const TEMPLATE = '{proposal_summary}';
const EDIT = 'edit-project_description_template';

const call = {
  uuid: 'call-uuid',
  state: 'active',
  name: 'Call',
  description: '',
  project_description_template: TEMPLATE,
} as any;

const renderSection = () =>
  renderWithProviders(
    <CallGeneralSection call={call} refetch={vi.fn()} loading={false} />,
  );

const openDialog = async (user) => {
  await user.click(screen.getByTestId(EDIT));
  const [, dialogProps] = vi.mocked(useModal().openDialog).mock.lastCall as any;
  renderWithProviders(<EditFieldDialog {...dialogProps} />);
};

const input = () => screen.getByRole('textbox');
const confirm = (user) =>
  user.click(screen.getByRole('button', { name: 'Confirm' }));

const savedTemplate = (value: string) =>
  waitFor(() =>
    expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
      path: { uuid: 'call-uuid' },
      body: { project_description_template: value },
    }),
  );

describe('CallGeneralSection project description template', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({ uuid: 'u1', is_staff: true } as any);
    vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
  });

  it('saves a changed template', async () => {
    const user = userEvent.setup();
    renderSection();
    expect(screen.getByText(TEMPLATE)).toBeInTheDocument();
    await openDialog(user);

    await user.click(input());
    await user.paste(' of {call_name}');
    await confirm(user);

    await savedTemplate('{proposal_summary} of {call_name}');
  });

  it('clears the template', async () => {
    const user = userEvent.setup();
    renderSection();
    await openDialog(user);

    await user.clear(input());
    await confirm(user);

    await savedTemplate('');
  });

  it('lists the placeholders and warns who sees the description', async () => {
    const user = userEvent.setup();
    renderSection();
    await openDialog(user);

    expect(
      screen.getByText('More people see this than the proposal'),
    ).toBeInTheDocument();
    for (const name of ['{proposal_summary}', '{proposal_description}']) {
      expect(screen.getByRole('cell', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('cell', { name: '{year}' })).toBeInTheDocument();
  });

  it('shows why the backend refuses a template', async () => {
    const reason = 'Unknown placeholder {pi}.';
    vi.mocked(proposalProtectedCallsPartialUpdate).mockRejectedValue({
      project_description_template: [reason],
      status: 400,
      response: { status: 400 },
    });
    const user = userEvent.setup();
    renderSection();
    await openDialog(user);

    await user.click(input());
    await user.paste(' {pi}');
    await confirm(user);

    expect(await screen.findByText(reason)).toBeInTheDocument();
  });

  it('is not shown to who does not manage the call', () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'u2',
      is_staff: false,
      permissions: [],
    } as any);
    renderSection();

    expect(screen.getByText('Project name template')).toBeInTheDocument();
    expect(screen.queryByTestId(EDIT)).not.toBeInTheDocument();
    expect(screen.queryByText(TEMPLATE)).not.toBeInTheDocument();
  });
});
