import { describe, expect, it } from 'vitest';

import { captureContext, describeBrowser } from './context';

describe('describeBrowser', () => {
  it.each([
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
      'Edge 120 / Windows',
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      'Chrome 121 / Mac OS X',
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
      'Safari 17 / Mac OS X',
    ],
    [
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      'Chrome 120 / Android',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
      'Safari 17 / iPhone',
    ],
    [
      'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0',
      'Firefox 121 / Linux',
    ],
  ])('names %s', (userAgent, expected) => {
    expect(describeBrowser(userAgent)).toBe(expected);
  });
});

const visit = (pathname: string) =>
  Object.defineProperty(window, 'location', {
    value: { ...window.location, pathname },
    writable: true,
  });

const routerAt = (name: string, params: Record<string, unknown>) =>
  ({ globals: { current: { name }, params } }) as any;

describe('captureContext', () => {
  it('keeps secret route parameters out of the report', () => {
    visit('/reviewer-invitation/s3cr3t-token/');
    const context = captureContext(
      routerAt('reviewer-invitation-accept', {
        token: 's3cr3t-token',
        '#': null,
      }),
      {},
    );
    expect(context.route_params).toBeUndefined();
    expect(context.path).toBe('/reviewer-invitation/…/');
    expect(JSON.stringify(context)).not.toContain('s3cr3t-token');
  });

  it('keeps ordinary route parameters', () => {
    visit('/projects/abc/');
    const context = captureContext(
      routerAt('project.dashboard', { uuid: 'abc' }),
      {},
    );
    expect(context.route_params).toEqual({ uuid: 'abc' });
    expect(context.path).toBe('/projects/abc/');
  });
});
