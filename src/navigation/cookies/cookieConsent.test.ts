import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usersMeCookieConsentUpdate } from 'waldur-js-client';

const applyAnalyticsConsent = vi.hoisted(() => vi.fn());
const matomoConfigured = vi.hoisted(() => vi.fn(() => true));

vi.mock('@/core/matomo', () => ({
  applyAnalyticsConsent,
  matomoConfigured,
}));

vi.mock('@/core/StorageManager', () => ({
  ImpersonationStorage: { get: vi.fn(() => null) },
}));

import { ImpersonationStorage } from '@/core/StorageManager';

import {
  accountAnalytics,
  canRecordOnAccount,
  initialAnalyticsEnabled,
  forgetAnalyticsVisit,
  reconcileCookieConsent,
  rememberAnalyticsChoice,
  resetCookieConsentUploads,
} from './cookieConsent';
import {
  getConsent,
  getVisitChoice,
  markVisitChoice,
  setConsent,
} from './CookiesStorage';

const put = vi.mocked(usersMeCookieConsentUpdate);

const saved = {
  analytics: true,
  version: '',
  modified: '2026-06-01T00:00:00Z',
};

const undecided = {
  uuid: 'user-1',
  cookie_consent: { analytics: null, version: '', modified: null },
};

describe('cookie consent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCookieConsentUploads();
    localStorage.clear();
    sessionStorage.clear();
    matomoConfigured.mockReturnValue(true);
    vi.mocked(ImpersonationStorage.get).mockReturnValue(null);
    put.mockImplementation((options) =>
      Promise.resolve({
        data: { ...saved, analytics: options.body.analytics },
      } as never),
    );
  });

  it('lets the account win over a different choice in this browser', () => {
    setConsent('essential');
    const user = {
      uuid: 'user-1',
      cookie_consent: {
        analytics: true,
        version: '',
        modified: saved.modified,
      },
    };

    reconcileCookieConsent(user);

    expect(applyAnalyticsConsent).toHaveBeenCalledWith(true);
    expect(put).not.toHaveBeenCalled();
    expect(initialAnalyticsEnabled(user)).toBe(true);
  });

  it('stops analytics when the account has refused them', () => {
    setConsent('true');

    reconcileCookieConsent({
      uuid: 'user-1',
      cookie_consent: { analytics: false, version: '', modified: null },
    });

    expect(applyAnalyticsConsent).toHaveBeenCalledWith(false);
    expect(put).not.toHaveBeenCalled();
  });

  it('uploads an acceptance made in this visit when the account has not decided', async () => {
    markVisitChoice('true');

    reconcileCookieConsent(undecided);
    reconcileCookieConsent(undecided);

    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { analytics: true },
      }),
    );
    expect(getVisitChoice()).toBe('true');
  });

  it('uploads a refusal made in this visit when the account has not decided', async () => {
    markVisitChoice('essential');

    reconcileCookieConsent(undecided);

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith(
        expect.objectContaining({ body: { analytics: false } }),
      ),
    );
  });

  it('does not upload a leftover local choice onto an undecided account', () => {
    setConsent('true');

    reconcileCookieConsent(undecided);

    expect(put).not.toHaveBeenCalled();
    expect(applyAnalyticsConsent).not.toHaveBeenCalled();
  });

  it('writes a refusal from this visit over an older acceptance on the account', async () => {
    markVisitChoice('essential');
    const before = {
      uuid: 'user-1',
      cookie_consent: {
        analytics: true,
        version: '',
        modified: saved.modified,
      },
    };

    reconcileCookieConsent(before);

    expect(applyAnalyticsConsent).toHaveBeenCalledWith(false);
    expect(initialAnalyticsEnabled(before)).toBe(false);
    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put).toHaveBeenCalledWith(
      expect.objectContaining({ body: { analytics: false } }),
    );
    expect(getVisitChoice()).toBe('essential');

    put.mockClear();
    reconcileCookieConsent(before);
    expect(put).not.toHaveBeenCalled();
    expect(getVisitChoice()).toBe('essential');

    reconcileCookieConsent({
      uuid: 'user-1',
      cookie_consent: { analytics: false, version: '', modified: null },
    });
    expect(put).not.toHaveBeenCalled();
    expect(getVisitChoice()).toBeNull();
  });

  it('drops the visit mark when the account already matches it', () => {
    markVisitChoice('true');

    reconcileCookieConsent({
      uuid: 'user-1',
      cookie_consent: {
        analytics: true,
        version: '',
        modified: saved.modified,
      },
    });

    expect(put).not.toHaveBeenCalled();
    expect(applyAnalyticsConsent).toHaveBeenCalledWith(true);
    expect(getVisitChoice()).toBeNull();
  });

  it('does not upload a dismissed essential-cookies notice as an acceptance', () => {
    setConsent('true');
    markVisitChoice('true');
    matomoConfigured.mockReturnValue(false);

    reconcileCookieConsent(undecided);

    expect(put).not.toHaveBeenCalled();
    expect(applyAnalyticsConsent).not.toHaveBeenCalled();
    expect(initialAnalyticsEnabled(undecided)).toBe(false);
  });

  it('does nothing while the API has no cookie_consent field', () => {
    setConsent('true');

    reconcileCookieConsent({ uuid: 'user-1' });

    expect(applyAnalyticsConsent).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(accountAnalytics({ uuid: 'user-1' })).toBeUndefined();
  });

  it('applies this visit locally when the API cannot store it yet', () => {
    markVisitChoice('essential');

    reconcileCookieConsent({ uuid: 'user-1' });

    expect(applyAnalyticsConsent).toHaveBeenCalledWith(false);
    expect(put).not.toHaveBeenCalled();
    expect(getVisitChoice()).toBe('essential');
  });

  it('does not copy or overwrite a choice while impersonating', () => {
    setConsent('true');
    markVisitChoice('essential');
    vi.mocked(ImpersonationStorage.get).mockReturnValue('staff');

    reconcileCookieConsent({
      uuid: 'user-1',
      cookie_consent: { analytics: false, version: '', modified: null },
    });

    expect(applyAnalyticsConsent).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(getConsent()).toBe('true');
    expect(getVisitChoice()).toBe('essential');
    expect(canRecordOnAccount(undecided)).toBe(false);
  });

  it('retries an upload that failed', async () => {
    markVisitChoice('essential');
    put.mockRejectedValueOnce(new Error('offline'));

    reconcileCookieConsent(undecided);
    await expect(put.mock.results[0]?.value).rejects.toThrow('offline');
    reconcileCookieConsent(undecided);

    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(2));
  });

  it('remembers a banner choice locally and on the account', async () => {
    const onSaved = vi.fn();

    rememberAnalyticsChoice(false, undecided, onSaved);

    expect(applyAnalyticsConsent).toHaveBeenCalledWith(false);
    await vi.waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith(
        expect.objectContaining({ analytics: false }),
      ),
    );
    expect(put).toHaveBeenCalledWith(
      expect.objectContaining({ body: { analytics: false } }),
    );
    expect(getVisitChoice()).toBe('essential');
  });

  it('drops this visit on sign-out so the next account keeps its own choice', async () => {
    markVisitChoice('essential');
    reconcileCookieConsent(undecided);
    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1));

    forgetAnalyticsVisit();

    expect(getVisitChoice()).toBeNull();
    put.mockClear();
    applyAnalyticsConsent.mockClear();
    reconcileCookieConsent({
      uuid: 'user-2',
      cookie_consent: { analytics: true, version: '', modified: null },
    });

    expect(put).not.toHaveBeenCalled();
    expect(applyAnalyticsConsent).toHaveBeenCalledWith(true);
  });

  it('keeps a banner choice local when the account cannot store one', () => {
    rememberAnalyticsChoice(true, { uuid: 'user-1' });

    expect(applyAnalyticsConsent).toHaveBeenCalledWith(true);
    expect(put).not.toHaveBeenCalled();
    expect(getVisitChoice()).toBe('true');
  });
});
