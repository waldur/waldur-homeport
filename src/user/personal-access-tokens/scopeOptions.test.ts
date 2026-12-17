import { describe, expect, it } from 'vitest';

import { PermissionEnum } from '@/permissions/enums';

import { getScopeOptions } from './scopeOptions';

describe('getScopeOptions', () => {
  it('offers the permissions the user may delegate, labelled with their group', () => {
    expect(getScopeOptions(new Set([PermissionEnum.LIST_RESOURCES]))).toEqual([
      {
        value: PermissionEnum.LIST_RESOURCES,
        label: 'Customer actions for resources: List resource',
      },
    ]);
  });

  it('leaves out permissions the user may not delegate', () => {
    expect(getScopeOptions(new Set())).toEqual([]);
  });

  // A pipeline reveals keys with a token carrying this scope: the user's own
  // API token needs a re-authentication grant to reveal one.
  it('offers revealing API keys to a user who holds it', () => {
    const options = getScopeOptions(
      new Set([
        PermissionEnum.LIST_RESOURCES,
        PermissionEnum.REVEAL_RESOURCE_API_KEY,
      ]),
    );
    expect(options.map(({ value }) => value)).toContain(
      PermissionEnum.REVEAL_RESOURCE_API_KEY,
    );
  });
});
