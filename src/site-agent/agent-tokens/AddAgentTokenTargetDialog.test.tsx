import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  personalAccessTokensTemplateTargetsList,
  serviceAccountTokensAddTarget,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { openAndSelectOptionInContainer } from '@/test/select';

import { AddAgentTokenTargetDialog } from './AddAgentTokenTargetDialog';

const target = (uuid: string, name: string) => ({
  type: 'offering',
  uuid,
  name,
  context: 'Org',
  features: [],
  staff_access: true,
  bindings: [],
});

const row = {
  uuid: 'token-1',
  name: 'Site agent: HPC',
  username: 'site-agent-hpc',
  is_active: true,
  allowed_scopes: [{ type: 'offering', uuid: 'hpc-uuid', name: 'HPC' }],
} as any;

describe('AddAgentTokenTargetDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(personalAccessTokensTemplateTargetsList).mockResolvedValue({
      data: [target('hpc-uuid', 'HPC'), target('gpu-uuid', 'GPU')],
      response: { headers: new Headers({ 'x-result-count': '2' }) },
    } as any);
    vi.mocked(serviceAccountTokensAddTarget).mockResolvedValue({
      data: {},
    } as any);
  });

  it('adds the offering and shows the entry to add to the agent', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    renderWithProviders(
      <AddAgentTokenTargetDialog resolve={{ row, refetch }} />,
    );

    await openAndSelectOptionInContainer(user, document.body, /GPU/);
    // The offering the token already serves is not offered again.
    expect(
      screen.queryByRole('option', { name: /HPC/ }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(serviceAccountTokensAddTarget).toHaveBeenCalledWith({
        path: { uuid: 'token-1' },
        body: {
          template: 'site_agent',
          target_type: 'offering',
          target_uuid: 'gpu-uuid',
        },
      }),
    );
    expect(refetch).toHaveBeenCalled();
    expect(
      await screen.findByText(/waldur_offering_uuid: "gpuuuid"/),
    ).toBeInTheDocument();
    // An entry for the existing list, not a whole file that would replace it.
    expect(screen.queryByText(/^offerings:/m)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Save this file as config.yaml/),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText(/<YOUR_API_TOKEN_HERE>/).length).toBeGreaterThan(
      0,
    );
  });
});
