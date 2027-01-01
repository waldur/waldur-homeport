import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { router } from '@/router';

const {
  peekReturnUrlMock,
  returnToMicroAppMock,
  getBlockedNavigationMock,
  clearBlockedNavigationMock,
} = vi.hoisted(() => ({
  peekReturnUrlMock: vi.fn(),
  returnToMicroAppMock: vi.fn(),
  getBlockedNavigationMock: vi.fn(),
  clearBlockedNavigationMock: vi.fn(),
}));

// `@/router` is mocked globally (test/mocks/router.js).
vi.mock('@/auth/authNavigation', () => ({
  peekReturnUrl: peekReturnUrlMock,
  returnToMicroApp: returnToMicroAppMock,
}));

vi.mock('./blockedNavigation', () => ({
  getBlockedNavigation: getBlockedNavigationMock,
  clearBlockedNavigation: clearBlockedNavigationMock,
  getStateLabel: (name: string) => `label of ${name}`,
}));

import { useResumeAfterProfileGate } from './useResumeAfterProfileGate';

const MICRO_APP = 'http://localhost/ai-inference/keys/?tab=all#billing';
const BLOCKED = { toState: 'project.details', toParams: { uuid: '1' } };

type Props = Parameters<typeof useResumeAfterProfileGate>[0];

/** Mounted blocked, then the profile is completed. */
const completeProfile = (isPersonal = true) => {
  const { rerender, result } = renderHook(
    (props: Props) => useResumeAfterProfileGate(props),
    { initialProps: { isPersonal, loaded: true, isValid: false } },
  );
  rerender({ isPersonal, loaded: true, isValid: true });
  return result;
};

describe('useResumeAfterProfileGate', () => {
  const goMock = vi.mocked(router.stateService.go);

  beforeEach(() => {
    vi.clearAllMocks();
    getBlockedNavigationMock.mockReturnValue(null);
    peekReturnUrlMock.mockReturnValue(undefined);
    returnToMicroAppMock.mockReturnValue(false);
  });

  it('resumes the page the gate stopped once the profile is complete', () => {
    getBlockedNavigationMock.mockReturnValue(BLOCKED);

    const result = completeProfile();

    expect(goMock).toHaveBeenCalledWith('project.details', { uuid: '1' });
    expect(clearBlockedNavigationMock).toHaveBeenCalledTimes(1);
    expect(result.current?.label).toBe('label of project.details');
  });

  it('goes back to the micro-app the sign-in came from instead', () => {
    getBlockedNavigationMock.mockReturnValue(BLOCKED);
    peekReturnUrlMock.mockReturnValue(MICRO_APP);
    returnToMicroAppMock.mockReturnValue(true);

    completeProfile();

    expect(returnToMicroAppMock).toHaveBeenCalledTimes(1);
    expect(goMock).not.toHaveBeenCalled();
    expect(clearBlockedNavigationMock).toHaveBeenCalledTimes(1);
  });

  // The portal's own target was its landing page, which is not worth
  // resuming, so the gate stored no page: the micro-app is all there is.
  it('goes back to the micro-app when the gate stored no page', () => {
    peekReturnUrlMock.mockReturnValue(MICRO_APP);
    returnToMicroAppMock.mockReturnValue(true);

    completeProfile();

    expect(returnToMicroAppMock).toHaveBeenCalledTimes(1);
    expect(goMock).not.toHaveBeenCalled();
  });

  it('stays while the profile is still incomplete', () => {
    peekReturnUrlMock.mockReturnValue(MICRO_APP);

    renderHook(() =>
      useResumeAfterProfileGate({
        isPersonal: true,
        loaded: true,
        isValid: false,
      }),
    );

    expect(returnToMicroAppMock).not.toHaveBeenCalled();
  });

  it('does not move someone who was never seen blocked', () => {
    getBlockedNavigationMock.mockReturnValue(BLOCKED);
    peekReturnUrlMock.mockReturnValue(MICRO_APP);

    renderHook(() =>
      useResumeAfterProfileGate({
        isPersonal: true,
        loaded: true,
        isValid: true,
      }),
    );

    expect(returnToMicroAppMock).not.toHaveBeenCalled();
    expect(goMock).not.toHaveBeenCalled();
  });

  it("leaves a staff member editing another user's profile alone", () => {
    peekReturnUrlMock.mockReturnValue(MICRO_APP);

    completeProfile(false);

    expect(returnToMicroAppMock).not.toHaveBeenCalled();
  });

  it('does nothing with neither a page nor a micro-app to return to', () => {
    completeProfile();

    expect(returnToMicroAppMock).not.toHaveBeenCalled();
    expect(goMock).not.toHaveBeenCalled();
  });
});
