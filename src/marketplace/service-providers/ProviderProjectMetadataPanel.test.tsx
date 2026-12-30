import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ProjectMetadataAnswer } from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';

import { ProviderProjectMetadataPanel } from './ProviderProjectMetadataPanel';

const answers = [
  {
    question_uuid: 'q1',
    question: 'Call ID',
    question_type: 'text_input',
    answer: 'EXT-2026-042',
  },
  {
    question_uuid: 'q2',
    question: 'Project type',
    question_type: 'single_select',
    answer: 'Academic',
  },
] as unknown as ProjectMetadataAnswer[];

describe('ProviderProjectMetadataPanel', () => {
  it('renders a row per answer with question and resolved answer', () => {
    const { container } = render(
      <ProviderProjectMetadataPanel answers={answers} />,
    );
    expect(container.textContent).toContain('Call ID');
    expect(container.textContent).toContain('EXT-2026-042');
    expect(container.textContent).toContain('Project type');
    expect(container.textContent).toContain('Academic');
  });

  it('joins list answers (multi-select) for display', () => {
    const multi = [
      {
        question_uuid: 'q3',
        question: 'Tags',
        question_type: 'multi_select',
        answer: ['Alpha', 'Beta'],
      },
    ] as unknown as ProjectMetadataAnswer[];
    const { container } = render(
      <ProviderProjectMetadataPanel answers={multi} />,
    );
    expect(container.textContent).toContain('Alpha, Beta');
  });

  it('renders a single file answer as its filename', () => {
    const fileAnswers = [
      {
        question_uuid: 'q4',
        question: 'Charter',
        question_type: 'file',
        answer: {
          name: 'charter.pdf',
          stored_file_id: '1f1e5c1a-0b7d-4c3e-9a51-6d2f8e4b7c01',
          size: 2048,
        },
      },
    ] as unknown as ProjectMetadataAnswer[];
    const { container } = render(
      <ProviderProjectMetadataPanel answers={fileAnswers} />,
    );
    expect(container.textContent).toContain('charter.pdf');
    expect(container.textContent).not.toContain('[object Object]');
  });

  it('lists each file of a multiple file answer', () => {
    const fileAnswers = [
      {
        question_uuid: 'q5',
        question: 'Documents',
        question_type: 'multiple_files',
        answer: [
          {
            name: 'a.pdf',
            stored_file_id: '1f1e5c1a-0b7d-4c3e-9a51-6d2f8e4b7c01',
          },
          {
            name: 'b.png',
            stored_file_id: '2a2b6d3c-1e8f-4d4a-8b62-7e3a9f5c8d02',
          },
        ],
      },
    ] as unknown as ProjectMetadataAnswer[];
    const { container } = render(
      <ProviderProjectMetadataPanel answers={fileAnswers} />,
    );
    expect(container.textContent).toContain('a.pdf');
    expect(container.textContent).toContain('b.png');
    expect(container.textContent).not.toContain('[object Object]');
  });

  it('shows when each answer was last updated', () => {
    const dated = [
      { ...answers[0], modified: '2026-09-14T10:15:00Z' },
    ] as unknown as ProjectMetadataAnswer[];
    const { container } = render(
      <ProviderProjectMetadataPanel answers={dated} />,
    );
    expect(container.textContent).toContain('Last updated');
    expect(container.textContent).toContain(
      formatDateTime('2026-09-14T10:15:00Z'),
    );
  });

  it('shows no timestamp for an answer without modified', () => {
    const { container } = render(
      <ProviderProjectMetadataPanel answers={answers} />,
    );
    expect(container.textContent).toContain('EXT-2026-042');
    expect(container.textContent).not.toContain('Last updated');
  });

  it('shows an empty state when there are no answers', () => {
    const { container } = render(<ProviderProjectMetadataPanel answers={[]} />);
    expect(container.textContent).toContain('No project metadata');
    expect(container.textContent).not.toContain('Call ID');
  });
});
