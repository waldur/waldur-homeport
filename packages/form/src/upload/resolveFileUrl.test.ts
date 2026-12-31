import { afterEach, describe, expect, it } from 'vitest';
import { configureApiClient } from 'waldur-api-client';

import { resolveFileUrl } from './resolveFileUrl';

describe('resolveFileUrl', () => {
  afterEach(() => {
    configureApiClient({ apiEndpoint: 'http://localhost:8080/' });
  });

  it("fetches a file the API linked on its proxy's upstream from the SPA's origin", () => {
    configureApiClient({ apiEndpoint: '/' });
    expect(resolveFileUrl('http://localhost:20310/api/media/abc/')).toBe(
      `${window.location.origin}/api/media/abc/`,
    );
  });

  it('makes a relative API path absolute, so the request helper does not prefix it again', () => {
    configureApiClient({ apiEndpoint: '/' });
    expect(resolveFileUrl('/api/media/abc/')).toBe(
      `${window.location.origin}/api/media/abc/`,
    );
  });

  it('leaves links alone where the API has an absolute endpoint', () => {
    configureApiClient({ apiEndpoint: 'https://api.example.org/' });
    expect(resolveFileUrl('https://api.example.org/api/media/abc/')).toBe(
      'https://api.example.org/api/media/abc/',
    );
  });

  it('leaves links outside the API alone', () => {
    configureApiClient({ apiEndpoint: '/' });
    expect(resolveFileUrl('https://cdn.example.org/logo.png')).toBe(
      'https://cdn.example.org/logo.png',
    );
  });
});
