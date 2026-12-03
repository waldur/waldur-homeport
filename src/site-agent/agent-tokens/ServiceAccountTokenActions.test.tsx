import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  personalAccessTokensDestroy,
  personalAccessTokensRotate,
  serviceAccountTokensDestroy,
  serviceAccountTokensRemoveTarget,
  serviceAccountTokensRotate,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { inActionsMenu, renderWithProviders } from '@/test/harness';

import {
  getAgentConfig,
  RemoveTargetAction,
  RevokeAction,
  RotateAction,
} from './ServiceAccountTokenActions';

// Capture the config handed to useManagedMutation (the hook itself is covered
// by its own test) to check which endpoint each action calls.
const { captured } = vi.hoisted(() => ({ captured: { value: null as any } }));

vi.mock('@/modal/useManagedMutation', () => ({
  useManagedMutation: (config: any) => {
    captured.value = config;
    return { isPending: false, mutate: vi.fn() };
  },
}));

const row = { uuid: 'token-1', is_active: true };

describe('service account token actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    captured.value = null;
  });

  it("rotates through the service account endpoint, not the caller's own", () => {
    renderWithProviders(inActionsMenu(<RotateAction row={row} />));
    captured.value.mutationFn();
    expect(serviceAccountTokensRotate).toHaveBeenCalledWith({
      path: { uuid: 'token-1' },
    });
    expect(personalAccessTokensRotate).not.toHaveBeenCalled();
  });

  it('shows the new secret with its user and agent configuration', () => {
    renderWithProviders(inActionsMenu(<RotateAction row={row} />));
    captured.value.onSuccess({
      data: {
        token: 'waldur_pat_new',
        name: 'Site agent: HPC',
        username: 'site-agent-hpc',
        allowed_scopes: [
          { type: 'offering', uuid: 'aaaa-bbbb', name: 'HPC' },
          { type: 'offering', uuid: 'cccc-dddd', name: 'GPU' },
        ],
      },
    });
    const { resolve } = vi.mocked(useModal().openDialog).mock.calls[0][1];
    expect(resolve.username).toBe('site-agent-hpc');
    expect(resolve.agentConfig).toContain('waldur_offering_uuid: "aaaabbbb"');
    expect(resolve.agentConfig).toContain('waldur_offering_uuid: "ccccdddd"');
    expect(resolve.agentConfig).toContain('waldur_api_token: "waldur_pat_new"');
  });

  it("revokes through the service account endpoint, not the caller's own", () => {
    renderWithProviders(inActionsMenu(<RevokeAction row={row} />));
    captured.value.mutationFn();
    expect(serviceAccountTokensDestroy).toHaveBeenCalledWith({
      path: { uuid: 'token-1' },
    });
    expect(personalAccessTokensDestroy).not.toHaveBeenCalled();
  });

  it('has no agent configuration for a token bound to no offering', () => {
    expect(
      getAgentConfig({
        token: 'waldur_pat_new',
        allowed_scopes: [{ type: 'customer', uuid: 'c-1', name: 'Org' }],
      }),
    ).toBeUndefined();
  });

  it('takes this offering off the token through remove_target', () => {
    const twoOfferings = {
      ...row,
      username: 'site-agent-hpc',
      allowed_scopes: [
        { type: 'offering', uuid: 'hpc-uuid', name: 'HPC' },
        { type: 'offering', uuid: 'gpu-uuid', name: 'GPU' },
      ],
    };
    renderWithProviders(
      inActionsMenu(
        <RemoveTargetAction
          row={twoOfferings}
          offering={{ uuid: 'gpu-uuid', name: 'GPU' }}
        />,
      ),
    );
    captured.value.mutationFn();
    expect(serviceAccountTokensRemoveTarget).toHaveBeenCalledWith({
      path: { uuid: 'token-1' },
      body: {
        template: 'site_agent',
        target_type: 'offering',
        target_uuid: 'gpu-uuid',
      },
    });
    expect(captured.value.confirmation.body).toContain('GPU');
    expect(captured.value.confirmation.body).toContain('site-agent-hpc');
  });

  it("does not offer to remove the token's only offering", () => {
    const oneOffering = {
      ...row,
      allowed_scopes: [{ type: 'offering', uuid: 'hpc-uuid', name: 'HPC' }],
    };
    renderWithProviders(
      inActionsMenu(
        <RemoveTargetAction
          row={oneOffering}
          offering={{ uuid: 'hpc-uuid', name: 'HPC' }}
        />,
      ),
    );
    expect(
      screen.getByRole('menuitem', { name: /Remove from this offering/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  });
});
