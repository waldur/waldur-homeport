import { beforeEach, describe, expect, it, vi } from 'vitest';

declare global {
  interface Window {
    _paq?: { push: (entry: unknown[]) => void; length?: number };
  }
}

const instructions: string[] = [];
let constructions = 0;

vi.mock('@jonkoops/matomo-tracker', () => ({
  default: class {
    // The real tracker writes through window._paq.push. After matomo.js
    // loads, that is a function on an object with no length.
    pushInstruction = (name: string) => {
      window._paq?.push([name]);
    };

    constructor() {
      constructions += 1;
      const queue = window._paq;
      if (queue && queue.length !== 0) return;
      const pending: unknown[][] = [];
      window._paq = {
        push(entry: unknown[]) {
          instructions.push(String(entry[0]));
          pending.push(entry);
        },
      };
    }
  },
}));

import {
  deleteMatomoCookies,
  initMatomoTracker,
  MatomoInstance,
  stopMatomoTracker,
} from './matomo';

describe('Matomo consent', () => {
  beforeEach(() => {
    instructions.length = 0;
    constructions = 0;
    window._paq = [];
    document.cookie.split(';').forEach((part) => {
      const name = part.split('=')[0]?.trim();
      if (name) document.cookie = `${name}=; Max-Age=0; path=/`;
    });
    stopMatomoTracker();
    window._paq = [];
    instructions.length = 0;
    constructions = 0;
  });

  it('deletes analytics cookies and leaves the session cookie', () => {
    document.cookie = '_pk_id.1.abcd=visitor; path=/';
    document.cookie = 'mtm_consent=1; path=/';
    document.cookie = 'sessionid=abc; path=/';

    deleteMatomoCookies();

    expect(document.cookie).not.toContain('_pk_id');
    expect(document.cookie).not.toContain('mtm_consent=');
    expect(document.cookie).toContain('sessionid');
  });

  it('leaves the withdrawal cookie for setConsentGiven to clear', () => {
    document.cookie = 'mtm_consent_removed=1; path=/';

    deleteMatomoCookies();

    expect(document.cookie).toContain('mtm_consent_removed');
  });

  it('stops a running tracker and still deletes cookies when none is running', () => {
    document.cookie = '_pk_ses.1.abcd=1; path=/';
    initMatomoTracker({
      isAllowed: true,
      urlBase: 'https://matomo.example/',
      siteId: 3,
    });
    expect(MatomoInstance).not.toBeNull();

    stopMatomoTracker();

    expect(MatomoInstance).toBeNull();
    expect(instructions).toContain('forgetConsentGiven');
    expect(instructions).toContain('deleteCookies');
    expect(document.cookie).not.toContain('_pk_ses');
  });

  it('gives consent on the first start, before the script has loaded', () => {
    initMatomoTracker({
      isAllowed: true,
      urlBase: 'https://matomo.example/',
      siteId: 3,
    });

    expect(instructions).toContain('setConsentGiven');
  });

  it('gives consent again after the script has replaced the queue', () => {
    initMatomoTracker({
      isAllowed: true,
      urlBase: 'https://matomo.example/',
      siteId: 3,
    });
    stopMatomoTracker();
    instructions.length = 0;
    // matomo.js has loaded: the queue is a push function and has no length.
    // A check of _paq.length cannot tell that tracking must be resumed.
    expect(window._paq?.length).toBeUndefined();
    document.cookie = 'mtm_consent_removed=1; path=/';

    initMatomoTracker({
      isAllowed: true,
      urlBase: 'https://matomo.example/',
      siteId: 3,
    });

    expect(instructions).toContain('setConsentGiven');
    expect(MatomoInstance).not.toBeNull();
  });

  it('does not build another tracker while one is already running', () => {
    const options = {
      isAllowed: true,
      urlBase: 'https://matomo.example/',
      siteId: 3,
    };
    initMatomoTracker(options);
    const built = constructions;

    initMatomoTracker(options);

    expect(constructions).toBe(built);
  });
});
