import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemDrOperationsList,
  infosystemDrPackagesCount,
  infosystemDrStatusLinksCreate,
  infosystemDrStatusLinksList,
  infosystemDrValidationsList,
  infosystemsDrOperation,
  infosystemsDrPolicyRetrieve,
  infosystemsDrValidationReportRetrieve,
} from 'waldur-js-client';

import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { DrHeader } from './DrHeader';
import { StatusLinksDialog, ValidationReportDialog } from './share';
import {
  formatClock,
  LastValidationBadge,
  openValidationReport,
  summarizeRun,
  ValidationRunDetails,
  ValidationsTable,
} from './validation';

/** The DR header's Actions menu, opened, and one of its items. */
const headerAction = async (name: string) => {
  await userEvent.click(
    within(await screen.findByTestId('dr-header')).getByRole('button', {
      name: 'Actions',
    }),
  );
  return screen.findByRole('menuitem', { name });
};

const INFOSYSTEM = {
  uuid: 'is-1',
  url: 'https://example.com/api/infosystems/is-1/',
  name: 'population-registry',
  customer: 'org-1',
} as any;

const level = (
  name: string,
  verdict: string,
  seconds: number,
  checks = [],
) => ({
  level: name,
  verdict,
  seconds,
  checks,
});

const PASSED = {
  uuid: 'run-12',
  number: 12,
  verdict: 'passed',
  revision: 'r-0012',
  started_at: '2026-11-20T10:00:00Z',
  finished_at: '2026-11-20T10:24:00Z',
  created: '2026-11-20T10:00:00Z',
  clone_seconds: 24 * 60,
  torn_down: true,
  operation: 'op-12',
  report_path: 'reports/run-12.json',
  report_sha256: 'ab12',
  signature_algorithm: 'ed25519',
  public_key_fingerprint: 'SHA256:xyz',
  levels: [
    level('package', 'passed', 42, [
      { name: 'sha256 manifest', verdict: 'passed' },
    ]),
    level('infrastructure', 'passed', 300, [
      { name: 'boot is-web-1', verdict: 'passed' },
    ]),
    level('connectivity', 'passed', 61, [
      { name: 'tcp is-web-1 -> is-app-1:8080', verdict: 'passed' },
    ]),
    level('application', 'passed', 75, [
      { name: 'GET /healthz', verdict: 'passed' },
    ]),
  ],
};

const FAILED = {
  ...PASSED,
  uuid: 'run-11',
  number: 11,
  verdict: 'failed',
  levels: [
    level('package', 'passed', 40),
    level('application', 'failed', 90, [
      { name: 'GET /healthz → 503', verdict: 'failed' },
    ]),
  ],
};

const POLICY = {
  executor: 'agent',
  store: 's-1',
  rpo: '1d',
  rto: '8h',
  dr_services: [],
  protection_status: {
    status: 'ok',
    last_backup_at: '2026-11-25T00:00:00Z',
    rpo_breached_since: null,
  },
  last_validation: {
    run_uuid: 'run-11',
    number: 11,
    verdict: 'failed',
    finished_at: '2026-11-23T00:00:00Z',
  },
  created: '2026-11-01T00:00:00Z',
};

const renderInStore = (element) =>
  renderWithProviders(<Provider store={store}>{element}</Provider>);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Validation runs', () => {
  it('says how long a step took as m:ss', () => {
    expect(formatClock(75)).toBe('1:15');
    expect(formatClock(3725)).toBe('1:02:05');
    expect(formatClock(null)).toBeNull();
  });

  it('sums a run up: the clone for a passed one, the first failure otherwise', () => {
    expect(summarizeRun(PASSED as any)).toBe(
      'clone up 24:00 · destroyed on completion',
    );
    expect(summarizeRun(FAILED as any)).toBe(
      'Application · GET /healthz → 503',
    );
  });

  it('lists the runs with their verdicts and summaries', async () => {
    vi.mocked(infosystemDrValidationsList).mockResolvedValue(
      mockListResponse([PASSED, FAILED]),
    );
    renderInStore(<ValidationsTable infosystem={INFOSYSTEM} />);
    expect(await screen.findByText(/Run #12/)).toBeInTheDocument();
    expect(screen.getByText('Passed')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(
      screen.getAllByTestId('dr-run-summary').map((cell) => cell.textContent),
    ).toEqual([
      'clone up 24:00 · destroyed on completion',
      'Application · GET /healthz → 503',
    ]);
    expect(infosystemDrValidationsList).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ infosystem_uuid: 'is-1' }),
      }),
    );
  });

  it('says what a validation is while there is none', async () => {
    vi.mocked(infosystemDrValidationsList).mockResolvedValue(
      mockListResponse([]),
    );
    renderInStore(<ValidationsTable infosystem={INFOSYSTEM} />);
    expect(
      await screen.findByText(/No validation has run yet/),
    ).toBeInTheDocument();
  });

  it('marks skipped and inconclusive checks apart from failed ones', () => {
    renderWithProviders(
      <ValidationRunDetails
        row={
          {
            ...PASSED,
            levels: [
              level('application', 'inconclusive', 10, [
                { name: 'GET /healthz', verdict: 'failed' },
                { name: 'GET /ready', verdict: 'inconclusive' },
                { name: 'GET /metrics', verdict: 'skipped' },
              ]),
            ],
          } as any
        }
      />,
    );
    expect(
      screen
        .getAllByTestId('dr-validation-check')
        .map((item) => item.textContent),
    ).toEqual(['✗ GET /healthz', '? GET /ready', '– GET /metrics']);
  });

  it('opens a run to its levels, checks, durations and signed report', () => {
    renderWithProviders(<ValidationRunDetails row={PASSED as any} />);
    const levels = screen.getAllByTestId('dr-validation-level');
    expect(levels.map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^Package integrityPassed.*sha256 manifest.*0:42$/),
      expect.stringMatching(/^InfrastructurePassed.*boot is-web-1.*5:00$/),
      expect.stringMatching(
        /^ConnectivityPassed.*tcp is-web-1 -> is-app-1:8080.*1:01$/,
      ),
      expect.stringMatching(/^ApplicationPassed.*GET \/healthz.*1:15$/),
    ]);
    const details = screen.getByTestId('dr-validation-details');
    expect(details).toHaveTextContent('Signed report');
    expect(details).toHaveTextContent('reports/run-12.json');
    expect(details).toHaveTextContent('ab12');
    expect(details).toHaveTextContent('SHA256:xyz');
    expect(
      screen.getByRole('button', { name: 'Copy report SHA-256' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Copy key fingerprint' }),
    ).toBeInTheDocument();
    expect(screen.getAllByTitle('SHA256:xyz').length).toBeGreaterThan(0);
  });
});

describe('DR header', () => {
  beforeEach(() => {
    vi.mocked(infosystemsDrPolicyRetrieve).mockResolvedValue({
      data: POLICY,
    } as any);
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([]),
    );
    vi.mocked(infosystemDrPackagesCount).mockResolvedValue(
      mockListResponse([], 3),
    );
  });

  it('leaves the objectives and the last validation to the Protection card', async () => {
    renderInStore(<DrHeader infosystem={INFOSYSTEM} canRequest canShare />);
    const header = await screen.findByTestId('dr-header');
    expect(header).not.toHaveTextContent('RPO');
    expect(within(header).queryByTestId('dr-last-validation')).toBeNull();
    expect(
      within(header).getByRole('button', { name: 'Actions' }),
    ).toBeInTheDocument();
  });

  it('marks a failed last validation red, with when', () => {
    renderWithProviders(<LastValidationBadge policy={POLICY as any} />);
    const last = screen.getByTestId('dr-last-validation');
    expect(last).toHaveAttribute('data-state', 'failed');
    expect(last).toHaveTextContent(/^Last validation failed · /);
  });

  it('starts a validation when there is a package and nothing running', async () => {
    vi.mocked(infosystemsDrOperation).mockResolvedValue({ data: {} } as any);
    renderInStore(<DrHeader infosystem={INFOSYSTEM} canRequest canShare />);
    // Enabled once the packages are counted.
    await waitFor(() => expect(infosystemDrPackagesCount).toHaveBeenCalled());
    const item = await headerAction('Validate now');
    await waitFor(() => expect(item).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(item);
    await waitFor(() =>
      expect(infosystemsDrOperation).toHaveBeenCalledWith({
        path: { uuid: 'is-1' },
        body: { operation: 'validate' },
      }),
    );
  });

  it('holds both buttons while an operation is running', async () => {
    vi.mocked(infosystemDrOperationsList).mockResolvedValue(
      mockListResponse([{ uuid: 'op-1', state: 'RUNNING' }]),
    );
    renderInStore(<DrHeader infosystem={INFOSYSTEM} canRequest canShare />);
    await waitFor(() => expect(infosystemDrOperationsList).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await headerAction('Validate now')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(
      screen.getByRole('menuitem', { name: 'Back up now' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('cannot validate without a package', async () => {
    vi.mocked(infosystemDrPackagesCount).mockResolvedValue(
      mockListResponse([], 0),
    );
    renderInStore(<DrHeader infosystem={INFOSYSTEM} canRequest canShare />);
    await waitFor(() => expect(infosystemDrPackagesCount).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await headerAction('Validate now')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(
      screen.getByRole('menuitem', { name: 'Back up now' }),
    ).not.toHaveAttribute('aria-disabled');
  });

  it('says there is no validation yet, neutral', () => {
    renderWithProviders(
      <LastValidationBadge
        policy={{ ...POLICY, last_validation: null } as any}
      />,
    );
    expect(screen.getByTestId('dr-last-validation')).toHaveTextContent(
      'Not validated yet',
    );
  });

  it('offers a reader no operation in the Actions menu', async () => {
    renderInStore(
      <DrHeader infosystem={INFOSYSTEM} canRequest={false} canShare={false} />,
    );
    await userEvent.click(
      within(await screen.findByTestId('dr-header')).getByRole('button', {
        name: 'Actions',
      }),
    );
    await screen.findByRole('menuitem', { name: 'Validation report' });
    expect(
      screen.queryByRole('menuitem', { name: 'Validate now' }),
    ).not.toBeInTheDocument();
  });
});

describe('Sharing the DR status', () => {
  it('shows a new link once, with a warning, and lists the links', async () => {
    vi.mocked(infosystemDrStatusLinksList).mockResolvedValue(
      mockListResponse([
        {
          uuid: 'l-1',
          note: 'Auditor',
          created_by_name: 'Organization Owner',
          created: '2026-11-01T00:00:00Z',
          expires_at: '2026-12-01T00:00:00Z',
          revoked_at: null,
          is_active: true,
        },
      ]),
    );
    vi.mocked(infosystemDrStatusLinksCreate).mockResolvedValue({
      data: {
        uuid: 'l-2',
        token: 'secret',
        public_url: 'https://portal.example.com/dr-status/secret',
      },
    } as any);
    renderInStore(<StatusLinksDialog resolve={{ infosystem: INFOSYSTEM }} />);
    expect(await screen.findByText('Auditor')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'New link' }));
    await userEvent.type(screen.getByLabelText('Note'), 'Board');
    await userEvent.click(screen.getByRole('button', { name: 'Create link' }));
    await waitFor(() =>
      expect(infosystemDrStatusLinksCreate).toHaveBeenCalledWith({
        body: expect.objectContaining({ infosystem: 'is-1', note: 'Board' }),
      }),
    );
    const created = await screen.findByTestId('dr-created-link');
    expect(created).toHaveTextContent(
      'https://portal.example.com/dr-status/secret',
    );
    expect(created).toHaveTextContent('it will not be shown again');
  });
});

describe('The validation report', () => {
  const REPORT = '<html><body><h1>Signed report</h1></body></html>';

  beforeEach(() => {
    vi.mocked(infosystemsDrValidationReportRetrieve).mockResolvedValue({
      data: REPORT,
    } as any);
  });

  it('returns the report to show in a frame, never opening a portal page', async () => {
    const open = vi.spyOn(window, 'open');
    await expect(
      openValidationReport(INFOSYSTEM, { from: '2026-01-01' }, 'open'),
    ).resolves.toBe(REPORT);
    expect(open).not.toHaveBeenCalled();
    expect(infosystemsDrValidationReportRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
      query: { from: '2026-01-01' },
      parseAs: 'text',
    });
    open.mockRestore();
  });

  it('shows the report in a sandboxed frame inside the dialog', async () => {
    renderWithProviders(
      <ValidationReportDialog resolve={{ infosystem: INFOSYSTEM }} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const frame = await screen.findByTestId('dr-report-frame');
    expect(frame).toHaveAttribute('sandbox', '');
    expect(frame).toHaveAttribute('srcdoc', REPORT);
  });
});
