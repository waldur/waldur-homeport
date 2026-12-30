import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { expect, it, vi } from 'vitest';
import {
  nestedReviewerProfileAffiliationsDestroy,
  nestedReviewerProfileAffiliationsList,
} from 'waldur-js-client';

import { createTablesStore } from 'waldur-table';

import { renderWithProviders } from '@/test/harness';

import { AffiliationsSection } from './AffiliationsSection';

it('removes the affiliations ticked', async () => {
  vi.mocked(nestedReviewerProfileAffiliationsList).mockResolvedValue({
    data: [
      {
        uuid: 'a1',
        organization_name_display: 'Org 1',
        position_title: 'Professor',
        start_date: '2020-01-01',
      },
    ],
    response: {
      headers: new Headers({
        'content-type': 'application/json',
        'x-result-count': '1',
      }),
    },
  } as any);
  vi.mocked(nestedReviewerProfileAffiliationsDestroy).mockResolvedValue(
    {} as any,
  );
  const user = userEvent.setup();
  renderWithProviders(
    <Provider store={createTablesStore()}>
      <AffiliationsSection profile={{ uuid: 'p1' } as any} />
    </Provider>,
  );
  const row = await screen.findByRole('row', { name: /Org 1/ });
  expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  await user.click(within(row).getByRole('checkbox'));
  await user.click(await screen.findByRole('button', { name: 'Remove' }));
  // The confirmation is the modal mock's, which says yes.
  await waitFor(() =>
    expect(nestedReviewerProfileAffiliationsDestroy).toHaveBeenCalledWith({
      path: { reviewer_profile_uuid: 'p1', uuid: 'a1' },
    }),
  );
});
