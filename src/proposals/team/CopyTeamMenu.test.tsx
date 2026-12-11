import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { CopyTeamMenu } from './RoundTeamsSection';

const { captured } = vi.hoisted(() => ({
  captured: { value: null as any },
}));

vi.mock('@/modal/useManagedMutation', () => ({
  useManagedMutation: (config: any) => {
    captured.value = config;
    return { isPending: false, mutate: vi.fn() };
  },
}));

// useNotify is mocked for every test (test/mocks/notify).
const notify = useNotify();

const rounds = [
  { uuid: 'round-1', name: 'Cut-off 1' },
  { uuid: 'round-2', name: 'Cut-off 2' },
] as any;

const renderMenu = () =>
  renderWithProviders(
    <CopyTeamMenu round={rounds[1]} rounds={rounds} onCopied={vi.fn()} />,
  );

describe('CopyTeamMenu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    captured.value = null;
  });

  it('says the team was copied when nobody was left out', () => {
    renderMenu();
    captured.value.onSuccess({ data: { granted: 2, skipped: [] } });
    expect(notify.showSuccess).toHaveBeenCalledWith(
      'The team has been copied.',
    );
    expect(notify.showRedirectMessage).not.toHaveBeenCalled();
  });

  it('names who was left out, and why', () => {
    renderMenu();
    captured.value.onSuccess({
      data: {
        granted: 1,
        skipped: [
          {
            user_uuid: 'u1',
            user_full_name: 'Jane Doe',
            role_name: 'ROUND.REVIEWER',
            reason: 'No signed contract for this round.',
          },
        ],
      },
    });
    expect(notify.showSuccess).not.toHaveBeenCalled();
    expect(notify.showRedirectMessage).toHaveBeenCalledWith(
      'The team has been copied, except for:',
      'Jane Doe: No signed contract for this round.',
    );
  });

  it('says nobody was copied when every role was refused', () => {
    renderMenu();
    captured.value.onSuccess({
      data: {
        granted: 0,
        skipped: [
          {
            user_uuid: 'u1',
            user_full_name: 'Jane Doe',
            role_name: 'ROUND.REVIEWER',
            reason: 'Not in good standing.',
          },
          {
            user_uuid: 'u2',
            user_full_name: 'John Roe',
            role_name: 'ROUND.PANEL_MEMBER',
            reason: 'John Roe has no signed expert contract for the round.',
          },
        ],
      },
    });
    expect(notify.showRedirectMessage).toHaveBeenCalledWith(
      'Nobody could be copied:',
      'Jane Doe: Not in good standing. John Roe has no signed expert contract for the round.',
    );
  });
});
