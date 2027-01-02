import { screen } from '@testing-library/react';
import { Settings } from 'luxon';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LanguageUtilsService } from 'waldur-i18n-runtime';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';

import et from '../../locales/et.json';
import fr from '../../locales/fr.json';
import lt from '../../locales/lt.json';

import { IssueDetailsContent } from './IssueDetailsContent';

vi.mock('./comments/IssueCommentsContainer', () => ({
  IssueCommentsContainer: () => null,
}));
vi.mock('./attachments/IssueAttachmentsContainer', () => ({
  IssueAttachmentsContainer: () => null,
}));
vi.mock('./IssueInfo', () => ({
  IssueLogButton: () => null,
  IssueSyncButton: () => null,
}));

const issue = {
  uuid: 'issue-1',
  key: 'WAL-1',
  summary: 'Broken VM',
  description: '',
  created: '2027-01-02T09:00:00Z',
} as any;

describe('IssueDetailsContent', () => {
  const support = ENV.plugins.WALDUR_SUPPORT;
  const { currentLanguage, dictionary } = LanguageUtilsService;
  const { defaultLocale } = Settings;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-01-05T09:00:00Z') });
    ENV.plugins.WALDUR_SUPPORT = { ACTIVE_BACKEND_TYPE: 'zammad' } as any;
  });

  afterEach(() => {
    vi.useRealTimers();
    ENV.plugins.WALDUR_SUPPORT = support;
    Object.assign(LanguageUtilsService, { currentLanguage, dictionary });
    Settings.defaultLocale = defaultLocale;
  });

  // The relative date already says "ago" in the user's language.
  it.each([
    ['en', {}, /^3 days ago, 2 Jan 2027/],
    ['et', et, /^3 päeva eest, 2\. jaan/],
    ['fr', fr, /^il y a 3 jours, le 2 janv\. 2027/],
    ['lt', lt, /^prieš 3 dienas, 2027/],
  ])('says once how long ago it was created (%s)', (code, words, text) => {
    LanguageUtilsService.currentLanguage = { code, label: code } as any;
    LanguageUtilsService.dictionary = words as Record<string, string>;
    Settings.defaultLocale = code;

    renderWithProviders(
      <IssueDetailsContent issue={issue} refetch={vi.fn()} />,
    );

    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
