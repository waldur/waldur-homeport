import { inActionsMenu, renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { RemoveMemberItem } from './RemoveMemberItem';

const renderItem = (disabledReason?: string) =>
  renderWithProviders(
    inActionsMenu(
      <RemoveMemberItem
        permission={{
          user_uuid: 'user-1',
          user_full_name: 'Ada',
          user_username: 'ada',
          role_name: 'CALL.PANEL_MEMBER',
        }}
        scope={{ uuid: 'call-uuid' }}
        scopeType="call"
        refetch={vi.fn()}
        disabledReason={disabledReason}
      />,
    ),
  );

describe('RemoveMemberItem', () => {
  it('can be chosen when nothing stands in the way', () => {
    renderItem();
    expect(
      screen.getByRole('menuitem', { name: /Remove/ }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('is disabled with the reason when the caller gives one', () => {
    renderItem('Keep one manager.');
    expect(screen.getByRole('menuitem', { name: /Remove/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
