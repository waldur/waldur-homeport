import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceResourcesReleaseTargetsRetrieve,
  marketplaceResourcesSwitchRelease,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { ChangeReleaseDialog } from './ChangeReleaseDialog';

const releaseTargets = (overrides = {}) => ({
  current_version: '1.0.0',
  current: {
    uuid: 'r-100',
    version: '1.0.0',
    status: 'available',
    stability: 'stable',
    released_at: null,
    changelog: '',
  },
  pending_version: '',
  change_refusal: '',
  settings: { enabled: true, label: 'Platform version', upgrade_policy: 'any' },
  targets: [
    {
      uuid: 'r-120',
      version: '1.2.0',
      status: 'available',
      stability: 'stable',
      released_at: '2026-11-01T00:00:00Z',
      changelog: 'Adds **GPUs**.',
      is_upgrade: true,
      included_releases: [
        {
          version: '1.1.0',
          released_at: '2026-10-01T00:00:00Z',
          changelog: 'Faster *storage*.',
        },
        {
          version: '1.2.0',
          released_at: '2026-11-01T00:00:00Z',
          changelog: 'Adds **GPUs**.',
        },
      ],
    },
    {
      uuid: 'r-090',
      version: '0.9.0',
      status: 'available',
      stability: 'stable',
      released_at: null,
      changelog: 'The old one.',
      is_upgrade: false,
      included_releases: [],
    },
  ],
  ...overrides,
});

const renderDialog = () =>
  renderWithProviders(
    <ChangeReleaseDialog
      resolve={{
        resource: {
          uuid: 'scope-uuid',
          name: 'My cluster',
          marketplace_resource_uuid: 'resource-uuid',
        },
        refetch: vi.fn(),
      }}
    />,
  );

describe('ChangeReleaseDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists the targets and marks the downgrade', async () => {
    vi.mocked(marketplaceResourcesReleaseTargetsRetrieve).mockResolvedValue({
      data: releaseTargets(),
    } as any);
    renderDialog();

    expect(
      await screen.findByText('Change Platform version'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Current Platform version/)).toBeInTheDocument();
    expect(screen.getByText('1.2.0')).toBeInTheDocument();
    expect(screen.getByText('0.9.0')).toBeInTheDocument();
    expect(screen.getByText('Upgrade')).toBeInTheDocument();
    expect(screen.getByText('Downgrade')).toBeInTheDocument();
    expect(marketplaceResourcesReleaseTargetsRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'resource-uuid' },
    });
  });

  it('shows the changelogs the selected target brings and submits it', async () => {
    vi.mocked(marketplaceResourcesReleaseTargetsRetrieve).mockResolvedValue({
      data: releaseTargets(),
    } as any);
    vi.mocked(marketplaceResourcesSwitchRelease).mockResolvedValue({
      data: { order_uuid: 'order-uuid' },
    } as any);
    renderDialog();

    await userEvent.click(await screen.findByText('1.2.0'));

    // Both releases passed on the way, each under its version, as markdown.
    const changelogs = await screen.findAllByTestId('release-changelog');
    expect(changelogs).toHaveLength(2);
    expect(changelogs[0]).toHaveTextContent('1.1.0');
    expect(screen.getByText('storage').tagName).toBe('EM');
    expect(screen.getByText('GPUs').tagName).toBe('STRONG');

    await userEvent.click(screen.getByText('Request for a change'));

    await waitFor(() => {
      expect(marketplaceResourcesSwitchRelease).toHaveBeenCalledWith({
        path: { uuid: 'resource-uuid' },
        body: { release_version: '1.2.0' },
      });
      expect(useNotify().showSuccess).toHaveBeenCalled();
      expect(useModal().closeDialog).toHaveBeenCalled();
    });
  });

  it('sanitizes raw HTML in a changelog', async () => {
    vi.mocked(marketplaceResourcesReleaseTargetsRetrieve).mockResolvedValue({
      data: releaseTargets({
        targets: [
          {
            ...releaseTargets().targets[1],
            changelog: '<img src=x onerror="alert(1)"> Notes',
          },
        ],
      }),
    } as any);
    renderDialog();

    await userEvent.click(await screen.findByText('0.9.0'));

    // The changelog is sanitized: no event handler survives.
    const changelog = await screen.findByTestId('release-changelog');
    expect(changelog).toHaveTextContent('Notes');
    expect(changelog.innerHTML).not.toContain('onerror');
  });

  it('shows a pending change and keeps the submit disabled', async () => {
    vi.mocked(marketplaceResourcesReleaseTargetsRetrieve).mockResolvedValue({
      data: releaseTargets({ pending_version: '1.2.0' }),
    } as any);
    renderDialog();

    expect(
      await screen.findByText('A change to 1.2.0 is waiting to be completed.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByText('0.9.0'));
    expect(
      screen.getByRole('button', { name: 'Request for a change' }),
    ).toBeDisabled();
    expect(marketplaceResourcesSwitchRelease).not.toHaveBeenCalled();
  });

  it('says why the resource cannot move when there is no target', async () => {
    const reason = 'This offering does not allow changing the release.';
    vi.mocked(marketplaceResourcesReleaseTargetsRetrieve).mockResolvedValue({
      data: releaseTargets({ targets: [], change_refusal: reason }),
    } as any);
    renderDialog();

    expect(await screen.findByText(reason)).toBeInTheDocument();
  });
});
