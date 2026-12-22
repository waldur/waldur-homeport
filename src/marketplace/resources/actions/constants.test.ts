import { describe, expect, it } from 'vitest';

import { validateState } from '@/resource/actions/base';
import { ActionContext } from '@/resource/actions/types';

import { USAGE_REPORTABLE_STATES } from './constants';

const validate = validateState(...USAGE_REPORTABLE_STATES);

const check = (state: string) =>
  validate({ resource: { state } } as unknown as ActionContext);

describe('USAGE_REPORTABLE_STATES', () => {
  it.each(['OK', 'Updating', 'Terminating', 'Erred'])(
    'allows reporting usage for a resource in %s state',
    (state) => {
      expect(check(state)).toBeUndefined();
    },
  );

  it.each(['Creating', 'Terminated'])(
    'refuses reporting usage for a resource in %s state',
    (state) => {
      expect(check(state)).toBeTruthy();
    },
  );
});
