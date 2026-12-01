import { describe, expect, it } from 'vitest';

import { isNotBuilt } from './queries';

const resource = (state: string | null, resourceUuid: string | null = null) =>
  ({
    order_in_progress: state ? { state } : null,
    resource_uuid: resourceUuid,
  }) as Parameters<typeof isNotBuilt>[0];

describe('isNotBuilt', () => {
  it('holds a request waiting for someone', () => {
    expect(isNotBuilt(resource('pending-consumer'))).toBe(true);
    expect(isNotBuilt(resource('pending-provider'))).toBe(true);
  });

  it('holds an approved request until its VM exists', () => {
    expect(isNotBuilt(resource('executing'))).toBe(true);
    expect(isNotBuilt(resource('executing', 'vm-1'))).toBe(false);
  });

  it('lets go of a resource with no order in progress', () => {
    expect(isNotBuilt(resource(null, 'vm-1'))).toBe(false);
  });
});
