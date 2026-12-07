import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplaceResourcesReleaseTargetsRetrieve } from 'waldur-js-client';

import { inActionsMenu, renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ChangeReleaseAction } from './ChangeReleaseAction';

const resource = (releaseSettings = {}) =>
  ({
    uuid: 'resource-uuid',
    marketplace_resource_uuid: 'resource-uuid',
    state: 'OK',
    customer_uuid: 'customer-uuid',
    project_uuid: 'project-uuid',
    offering_release_settings: {
      enabled: true,
      label: 'Platform version',
      upgrade_policy: 'minor',
      ...releaseSettings,
    },
  }) as any;

const targets = (changeRefusal: string) =>
  ({
    data: {
      current_version: 'v1.0.0',
      current: null,
      pending_version: '',
      settings: { enabled: true, label: 'Platform version' },
      targets: [],
      change_refusal: changeRefusal,
    },
  }) as any;

const isDisabled = () =>
  screen.getByTestId('action-item-content').classList.contains('opacity-50');

const renderAction = (settings = {}) =>
  renderWithProviders(
    inActionsMenu(
      <ChangeReleaseAction resource={resource(settings)} refetch={vi.fn()} />,
    ),
  );

describe('ChangeReleaseAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({
      is_staff: true,
      permissions: [],
    } as any);
  });

  it('is not shown for an offering without releases', () => {
    renderAction({ enabled: false });

    expect(screen.queryByText(/Change Platform version/)).toBeNull();
    expect(marketplaceResourcesReleaseTargetsRetrieve).not.toHaveBeenCalled();
  });

  it('is enabled when the resource can move to another release', async () => {
    vi.mocked(marketplaceResourcesReleaseTargetsRetrieve).mockResolvedValue(
      targets(''),
    );
    renderAction();

    expect(
      await screen.findByText('Change Platform version'),
    ).toBeInTheDocument();
    await waitFor(() => expect(isDisabled()).toBe(false));
  });

  it('is disabled with the reason the server gives', async () => {
    const reason =
      'An order changing the release of this resource is not finished.';
    vi.mocked(marketplaceResourcesReleaseTargetsRetrieve).mockResolvedValue(
      targets(reason),
    );
    renderAction();

    await screen.findByText('Change Platform version');
    await waitFor(() => expect(isDisabled()).toBe(true));
    await userEvent.hover(screen.getByTestId('QuestionIcon'));
    expect(await screen.findAllByText(reason)).not.toHaveLength(0);
  });

  it('is shown, disabled, for an offering that keeps the ordered release', async () => {
    vi.mocked(marketplaceResourcesReleaseTargetsRetrieve).mockResolvedValue(
      targets('This offering does not allow changing the release.'),
    );
    renderAction({ upgrade_policy: 'none' });

    await screen.findByText('Change Platform version');
    await waitFor(() => expect(isDisabled()).toBe(true));
  });
});
