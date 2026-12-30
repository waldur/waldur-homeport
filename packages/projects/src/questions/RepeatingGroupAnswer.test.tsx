import { renderWithProviders } from '@/test/harness';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'waldur-auth-core';
import {
  formatDate,
  formatDateTime,
  parseCalendarDate,
} from 'waldur-i18n-runtime';
import { saveFile } from 'waldur-ui';

import { RepeatingGroupAnswer } from './RepeatingGroupAnswer';
import { fitsTable, RepeatingGroupQuestion } from './RepeatingGroupField';

vi.mock('waldur-auth-core', async (original) => ({
  ...(await original<typeof import('waldur-auth-core')>()),
  get: vi.fn(),
}));
vi.mock('waldur-ui', async (original) => ({
  ...(await original<typeof import('waldur-ui')>()),
  saveFile: vi.fn(),
}));

const REPORT_ID = '1f1e5c1a-0b7d-4c3e-9a51-6d2f8e4b7c01';
const SLIDES_ID = '2a2b6d3c-1e8f-4d4a-8b62-7e3a9f5c8d02';
const REPORT = new Blob(['report']);
const twoFiles = [
  { name: 'a.pdf', stored_file_id: REPORT_ID },
  { name: 'b.png', stored_file_id: SLIDES_ID },
];

/** A question of a group, its answer in a row, and how that answer reads. */
interface Case {
  name: string;
  child: RepeatingGroupQuestion['children'][number];
  value: unknown;
  check: (cell: HTMLElement) => Promise<void> | void;
}

const cases: Case[] = [
  {
    name: 'a file downloads through the media endpoint',
    child: { uuid: 'file', description: 'Report', question_type: 'file' },
    value: { name: 'report.pdf', stored_file_id: REPORT_ID, size: 2048 },
    check: async (cell) => {
      await userEvent.click(
        within(cell).getByRole('button', {
          name: 'Download report.pdf (2 KB)',
        }),
      );
      // The request helper puts the API's endpoint before the path.
      expect(get).toHaveBeenCalledWith(`/media/${REPORT_ID}/`);
      await waitFor(() =>
        expect(saveFile).toHaveBeenCalledWith(REPORT, 'report.pdf'),
      );
    },
  },
  {
    name: 'several files are each a download',
    child: {
      uuid: 'files',
      description: 'Attachments',
      question_type: 'multiple_files',
    },
    value: twoFiles,
    check: async (cell) => {
      const [first, second] = twoFiles;
      expect(
        within(cell).getByRole('button', { name: `Download ${first.name}` }),
      ).toBeInTheDocument();
      await userEvent.click(
        within(cell).getByRole('button', { name: `Download ${second.name}` }),
      );
      await waitFor(() =>
        expect(get).toHaveBeenCalledWith(`/media/${second.stored_file_id}/`),
      );
    },
  },
  {
    name: 'a file whose id is not a stored one is its name, never requested',
    child: { uuid: 'forged', description: 'Forged', question_type: 'file' },
    value: { name: 'forged.pdf', stored_file_id: '../../users/me' },
    check: (cell) => {
      expect(within(cell).getByText('forged.pdf')).toBeInTheDocument();
      expect(within(cell).queryByRole('button', { name: /forged/ })).toBeNull();
      expect(get).not.toHaveBeenCalled();
    },
  },
  {
    name: 'a date is the locale’s',
    child: { uuid: 'day', description: 'Start', question_type: 'date' },
    value: '2026-09-30',
    check: (cell) => {
      const shown = within(cell).getByText(
        formatDate(parseCalendarDate('2026-09-30')),
      );
      expect(shown).toHaveAttribute('datetime', '2026-09-30');
      expect(within(cell).queryByText('2026-09-30')).toBeNull();
    },
  },
  {
    name: 'a date and time is the locale’s',
    child: { uuid: 'at', description: 'At', question_type: 'datetime' },
    value: '2026-09-30T14:05:00+03:00',
    check: (cell) => {
      expect(
        within(cell).getByText(formatDateTime('2026-09-30T14:05:00+03:00')),
      ).toBeInTheDocument();
    },
  },
  {
    name: 'rich text is formatted, its HTML sanitized',
    child: { uuid: 'rich', description: 'Summary', question_type: 'rich_text' },
    value:
      '**Bold** move <img src="x.png" onerror="alert(1)"><script>alert(2)</script>',
    check: (cell) => {
      expect(within(cell).getByText('Bold').tagName).toBe('STRONG');
      expect(within(cell).queryByText('**Bold**', { exact: false })).toBeNull();
      expect(within(cell).getByRole('img')).not.toHaveAttribute('onerror');
      // Text queries skip scripts: look for the element itself.
      // eslint-disable-next-line testing-library/no-node-access
      expect(cell.querySelector('script')).toBeNull();
    },
  },
  {
    name: 'a scale answer is read against its length',
    child: {
      uuid: 'agree',
      description: 'Agreement',
      question_type: 'likert',
      likert_scale_length: 5,
    },
    value: 3,
    check: (cell) => {
      expect(within(cell).getByText('Agree (4/5)')).toBeInTheDocument();
    },
  },
  {
    name: 'a scale answer of unknown length is its number',
    child: { uuid: 'scale', description: 'Scale', question_type: 'likert' },
    value: 2,
    check: (cell) => {
      expect(within(cell).getByText('2')).toBeInTheDocument();
    },
  },
  {
    name: 'a select is its option’s label',
    child: {
      uuid: 'kind',
      description: 'Kind',
      question_type: 'single_select',
      question_options: [{ uuid: 'gpu', label: 'GPU' }],
    },
    value: ['gpu'],
    check: (cell) => {
      expect(within(cell).getByText('GPU')).toBeInTheDocument();
    },
  },
  {
    name: 'a yes/no reads Yes or No',
    child: { uuid: 'ok', description: 'Consent', question_type: 'boolean' },
    value: false,
    check: (cell) => {
      expect(within(cell).getByText('No')).toBeInTheDocument();
    },
  },
  {
    name: 'a phone number has its calling code apart',
    child: {
      uuid: 'phone',
      description: 'Phone',
      question_type: 'phone_number',
    },
    value: '+3725551234',
    check: (cell) => {
      expect(within(cell).getByText('+372 5551234')).toBeInTheDocument();
    },
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(get).mockResolvedValue(REPORT);
});

describe('RepeatingGroupAnswer cells in a table', () => {
  // A group of one question keeps its table whatever the question.
  it.each(cases)('$name', async ({ child, value, check }) => {
    renderWithProviders(
      <RepeatingGroupAnswer
        question={{ uuid: 'group', children: [child] }}
        rows={[{ [child.uuid]: value }]}
      />,
    );
    const table = screen.getByRole('table');
    expect(within(table).getByText(child.description)).toBeInTheDocument();
    await check(table);
  });
});

describe('RepeatingGroupAnswer cells in a row card', () => {
  const children = cases.map((testCase) => testCase.child);
  const row = Object.fromEntries(
    cases.map((testCase) => [testCase.child.uuid, testCase.value]),
  );

  it('lays the questions out as cards', () => {
    expect(fitsTable(children)).toBe(false);
  });

  it.each(cases)('$name', async ({ check }) => {
    renderWithProviders(
      <RepeatingGroupAnswer
        question={{ uuid: 'group', children }}
        rows={[row]}
      />,
    );
    expect(screen.queryByRole('table')).toBeNull();
    await check(screen.getByRole('group', { name: 'Row 1' }));
  });

  it('shows a dash for a blank answer', () => {
    renderWithProviders(
      <RepeatingGroupAnswer
        question={{ uuid: 'group', children }}
        rows={[{ phone: '+3725551234' }]}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getAllByText('—').length).toBe(children.length - 1);
  });
});
