import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type {
  OfferingUserWarnings,
  MissingOfferingUserKindEnum,
} from 'waldur-js-client';

import { OfferingUserWarningsBanner } from './OfferingUserWarningsBanner';

// The harness has no router; a Link only needs to show its label here.
vi.mock('@/core/Link', () => ({
  Link: ({ label, children }) => <span>{children ?? label}</span>,
}));

const empty = {
  account_warnings: {},
  missing_accounts: [],
  hidden_incomplete_profile: 0,
  offering_warnings: [],
  resources: [],
} as unknown as OfferingUserWarnings;

const renderBanner = (
  data: Partial<OfferingUserWarnings>,
  selected = [],
  onToggle = vi.fn(),
  onShowMissing = vi.fn(),
  attentionAccounts = 0,
) =>
  render(
    <OfferingUserWarningsBanner
      data={{ ...empty, ...data } as OfferingUserWarnings}
      attentionAccounts={attentionAccounts}
      providerUuid="provider"
      selected={selected}
      onToggle={onToggle}
      onShowMissing={onShowMissing}
    />,
  );

const missingRow = (kind: MissingOfferingUserKindEnum) => ({
  kind,
  user_uuid: kind,
  projects: [],
  last_failure: null,
});

describe('OfferingUserWarningsBanner', () => {
  it('renders nothing when there is nothing to say', () => {
    const { container } = renderBanner({});
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing for setup warnings alone: the hero shows them', () => {
    const { container } = renderBanner({
      offering_warnings: [{ code: 'usernames_disabled', count: 2 }],
    } as Partial<OfferingUserWarnings>);
    expect(container).toBeEmptyDOMElement();
  });

  it('counts the accounts that need attention, as the dashboards do', () => {
    renderBanner(
      {
        account_warnings: { no_username: 2, restricted: 4 },
        missing_accounts: [missingRow('missing')],
      } as unknown as Partial<OfferingUserWarnings>,
      [],
      vi.fn(),
      vi.fn(),
      2,
    );
    expect(screen.getByText('2 accounts need attention')).toBeInTheDocument();
    expect(
      screen.getByTestId('offering-user-warning-chip-no_username'),
    ).toHaveTextContent('2');
    expect(
      screen.getByTestId('offering-user-warning-chip-restricted'),
    ).toHaveTextContent('4');
    expect(
      screen.getByTestId('offering-user-warning-chip-missing'),
    ).toHaveTextContent('1 member without an account');
  });

  it('says members are missing when no account needs attention', () => {
    renderBanner({
      missing_accounts: [missingRow('missing')],
    } as unknown as Partial<OfferingUserWarnings>);
    expect(
      screen.getByText('Members are missing an account'),
    ).toBeInTheDocument();
  });

  it('does not count a member who only has to accept the terms', () => {
    renderBanner({
      missing_accounts: [missingRow('waiting_for_consent')],
    } as unknown as Partial<OfferingUserWarnings>);
    // Nothing for the provider to fix: a note, not an issue.
    expect(screen.getByText('Notes about accounts')).toBeInTheDocument();
    expect(
      screen.getByTestId('offering-user-warning-chip-missing'),
    ).toHaveTextContent('1 member without an account');
  });

  it('is a note when only deliberate states are present', () => {
    renderBanner({
      account_warnings: { restricted: 1 },
    } as unknown as Partial<OfferingUserWarnings>);
    expect(screen.getByText('Notes about accounts')).toBeInTheDocument();
  });

  it('toggles a warning and opens the Missing view', async () => {
    const onToggle = vi.fn();
    const onShowMissing = vi.fn();
    renderBanner(
      {
        account_warnings: { error: 1 },
        missing_accounts: [
          missingRow('missing'),
          missingRow('waiting_for_consent'),
        ],
      } as unknown as Partial<OfferingUserWarnings>,
      ['error'],
      onToggle,
      onShowMissing,
    );
    const chip = screen.getByTestId('offering-user-warning-chip-error');
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(chip);
    expect(onToggle).toHaveBeenCalledWith('error');
    await userEvent.click(
      screen.getByTestId('offering-user-warning-chip-missing'),
    );
    expect(onShowMissing).toHaveBeenCalled();
    expect(
      screen.getByText(
        '1 member without an account is waiting to accept the terms of service.',
      ),
    ).toBeInTheDocument();
  });

  it('lists resources whose members are not synced', () => {
    renderBanner({
      resources: [
        {
          resource_uuid: 'r1',
          resource_name: 'Cluster allocation',
          project_name: 'Research',
          codes: ['not_synced'],
        },
      ],
    } as unknown as Partial<OfferingUserWarnings>);
    expect(screen.getByText('Cluster allocation')).toBeInTheDocument();
    expect(screen.getByText('Not synced')).toBeInTheDocument();
  });
});
