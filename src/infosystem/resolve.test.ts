import { beforeEach, describe, expect, it, vi } from 'vitest';
import { infosystemEnvironmentsRetrieve } from 'waldur-js-client';

import { queryClient } from '@/core/queryClient';
import { goToErrorPage } from '@/error/utils';
import store from '@/store/store';
import { setCurrentCustomer } from '@/workspace/actions';

import { loadInfosystem } from './resolve';

vi.mock('@/error/utils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  goToErrorPage: vi.fn(),
}));

const transition = { params: () => ({ infosystem_uuid: 'is-1' }) } as any;

describe('loadInfosystem', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
    // A server error is retried with a back-off; not here.
    queryClient.setDefaultOptions({ queries: { retry: false } });
  });

  it.each([403, 500])(
    'leaves no organization current and shows the error page on %s',
    async (status) => {
      const dispatch = vi.spyOn(store, 'dispatch');
      const error = Object.assign(new Error('refused'), { status });
      vi.mocked(infosystemEnvironmentsRetrieve).mockRejectedValue(error);
      await loadInfosystem(transition);
      expect(goToErrorPage).toHaveBeenCalledWith(error);
      expect(dispatch).toHaveBeenCalledWith(setCurrentCustomer(null));
      dispatch.mockRestore();
    },
  );
});
