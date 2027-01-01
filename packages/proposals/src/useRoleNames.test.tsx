import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useGrants } from 'waldur-shell';

import { callManagerLabel, setRoleNameSource } from './roleNames';
import { useRoleNames } from './useRoleNames';

vi.mock('waldur-shell', () => ({ useGrants: vi.fn() }));

afterEach(() => setRoleNameSource(() => undefined));

it("names roles from the user's grants once they load", () => {
  vi.mocked(useGrants).mockReturnValue({ data: undefined } as any);
  const { rerender } = renderHook(() => {
    useRoleNames();
    return callManagerLabel();
  });
  expect(callManagerLabel()).toBe('call manager');

  vi.mocked(useGrants).mockReturnValue({
    data: { roleNames: new Map([['CALL.MANAGER', 'Programme officer']]) },
  } as any);
  rerender();
  expect(callManagerLabel()).toBe('Programme officer');
});
