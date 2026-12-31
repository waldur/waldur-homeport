import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';

import { mailTypesKey } from '../notifications/queries';
import { STEP_KINDS } from '../workflow/stepKinds.fixture';

import { WorkflowStepsSection } from './WorkflowStepsSection';

describe('WorkflowStepsSection', () => {
  it('has the wording of the mail read again once the steps change', async () => {
    vi.mocked(
      sdk.proposalProtectedCallsWorkflowStepKindsList,
    ).mockResolvedValue({ data: STEP_KINDS } as any);
    vi.mocked(sdk.proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
      data: [
        {
          uuid: 'step',
          key: 'check',
          name: 'Administrative check',
          kind: 'decision',
          order: 1,
          is_enabled: true,
          criteria: [],
          responsible_users: [],
        },
      ],
      // The table reads the headers too.
      response: {
        headers: new Headers({
          'content-type': 'application/json',
          'x-result-count': '1',
        }),
      },
    } as any);
    const { queryClient } = renderWithProviders(
      <Provider store={createTablesStore()}>
        <WorkflowStepsSection
          call={{ uuid: 'autumn', state: 'active' } as any}
          viewOnly
        />
      </Provider>,
    );
    const wording = mailTypesKey('autumn');
    queryClient.setQueryData(wording, []);
    expect(queryClient.getQueryState(wording)?.isInvalidated).toBe(false);

    expect(await screen.findAllByText('Administrative check')).not.toEqual([]);
    await waitFor(() =>
      expect(queryClient.getQueryState(wording)?.isInvalidated).toBe(true),
    );
  });
});
