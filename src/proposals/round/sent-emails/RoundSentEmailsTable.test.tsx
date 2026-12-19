import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { downloadFile } from '@/form/upload/FileDownloader';
import { useModal } from '@/modal/actions';
import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { RoundSentEmailsTable } from './RoundSentEmailsTable';

vi.mock('@/form/upload/FileDownloader', () => ({ downloadFile: vi.fn() }));

const { table } = vi.hoisted(() => ({
  table: {
    rows: [] as any[],
    filters: {} as any,
    props: null as any,
    fetch: vi.fn(),
  },
}));

vi.mock('waldur-table/src/useFilterValues', () => ({
  useFilterValues: () => table.filters,
}));

vi.mock('waldur-table/src/useTable', () => ({
  useTable: (options) => ({ options, fetch: table.fetch }),
}));

vi.mock('@/table/Table', () => ({
  default: (props) => {
    table.props = props;
    return (
      <>
        {props.tableActions}
        {table.rows.map((row) => (
          <div key={row.uuid} role="row">
            {props.columns.map((column, index) => (
              <span key={index}>{column.render({ row })}</span>
            ))}
            {props.rowActions({ row })}
          </div>
        ))}
      </>
    );
  },
}));

const mail = {
  uuid: 'm1',
  sent_at: '2026-12-01T10:00:00Z',
  proposal_uuid: 'p1',
  proposal_name: 'Plasma edge',
  proposal_slug: 'call-1-p1',
  template: 'proposal_state_changed',
  notification_key: 'proposal.proposal_state_changed',
  trigger: 'accepted',
  audience: 'applicant',
  step_name: 'Scientific review',
  email: 'applicant@example.com',
  user_full_name: 'Ada Applicant',
  subject: 'Accepted',
  status: 'sent',
  email_log_uuid: 'e1',
};

const renderMails = (rows: object[], filters = {}) => {
  table.rows = rows;
  table.filters = filters;
  renderWithProviders(
    <RoundSentEmailsTable round={{ uuid: 'r1', slug: 'call-1-r1' }} />,
  );
};

describe('RoundSentEmailsTable', () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists the round's mail with its recipient and whether it got out", () => {
    renderMails([
      mail,
      { ...mail, uuid: 'm2', status: 'failed', email_log_uuid: null },
    ]);
    const [sent, failed] = screen.getAllByRole('row');
    expect(within(sent).getByText('Plasma edge')).toBeInTheDocument();
    expect(within(sent).getByText('Proposal accepted')).toBeInTheDocument();
    expect(within(sent).getByText('Scientific review')).toBeInTheDocument();
    expect(within(sent).getByText('Ada Applicant')).toBeInTheDocument();
    expect(within(sent).getByText('Applicant')).toBeInTheDocument();
    expect(within(sent).getByText('applicant@example.com')).toBeInTheDocument();
    expect(within(sent).getByText('Handed over')).toBeInTheDocument();
    expect(within(failed).getByText('Failed')).toBeInTheDocument();
  });

  it('sends the chosen filters with the list and with its export', async () => {
    const user = userEvent.setup();
    renderMails([mail], {
      trigger: [{ value: 'accepted' }, { value: 'rejected' }],
      status: [{ value: 'failed' }],
    });
    expect(table.props.options.filter).toEqual({
      trigger: ['accepted', 'rejected'],
      status: ['failed'],
    });
    await user.click(screen.getByRole('button', { name: 'Export' }));
    await user.click(await screen.findByRole('menuitem', { name: 'CSV' }));
    expect(downloadFile).toHaveBeenCalledWith(
      expect.stringMatching(
        /file_format=csv&trigger=accepted&trigger=rejected&status=failed$/,
      ),
      'call-1-r1-sent-emails.csv',
    );
  });

  it('opens the text of a mail as it was sent', async () => {
    const user = userEvent.setup();
    const { openDialog } = useModal();
    renderMails([mail]);
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByText('View mail'));
    expect(vi.mocked(openDialog).mock.lastCall[1]).toMatchObject({
      resolve: { proposalUuid: 'p1', emailLogUuids: ['e1'] },
    });
  });

  it('reads the list again on request', async () => {
    const user = userEvent.setup();
    renderMails([mail]);
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(table.fetch).toHaveBeenCalledWith(true);
  });

  it.each([
    ['sent', 'The text of this mail was not kept.'],
    ['failed', 'It was not sent, so no text was kept.'],
  ])('says why a %s mail has no text to view', async (status, reason) => {
    const user = userEvent.setup();
    renderMails([{ ...mail, status, email_log_uuid: null }]);
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.hover(await screen.findByText('View mail'));
    expect((await screen.findAllByText(reason)).length).toBeGreaterThan(0);
  });

  it('downloads the export the server writes', async () => {
    const user = userEvent.setup();
    renderMails([mail]);
    await user.click(screen.getByRole('button', { name: 'Export' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Excel' }));
    expect(downloadFile).toHaveBeenCalledWith(
      expect.stringContaining(
        'api/call-rounds/r1/export-sent-emails/?file_format=xlsx',
      ),
      'call-1-r1-sent-emails.xlsx',
    );
  });

  it('reports an export that failed', async () => {
    const user = userEvent.setup();
    const error = new Error('down');
    vi.mocked(downloadFile).mockRejectedValueOnce(error);
    renderMails([mail]);
    await user.click(screen.getByRole('button', { name: 'Export' }));
    await user.click(await screen.findByRole('menuitem', { name: 'CSV' }));
    await waitFor(() =>
      expect(useNotify().showErrorResponse).toHaveBeenCalledWith(
        error,
        'Unable to download the export.',
      ),
    );
  });
});
