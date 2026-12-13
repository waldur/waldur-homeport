import { expect, it } from 'vitest';

import { FeedbackReport } from '../types';

import { toAnonymizedRow } from './anonymizedExport';

it('exports the feedback without who sent it and from where', () => {
  const row = toAnonymizedRow({
    comment: 'The order stays pending.',
    user_full_name: 'secret',
    user_email: 'secret',
    organization_names: ['secret'],
    internal_note: 'secret',
    resolution_message: 'secret',
    context: {
      route_name: 'marketplace-orders',
      path: 'secret',
      element: { selector: 'secret', page: 'secret' },
    },
  } as FeedbackReport);
  expect(row).toMatchObject({
    Comment: 'The order stays pending.',
    Route: 'marketplace-orders',
  });
  expect(JSON.stringify(row)).not.toContain('secret');
});
