import { renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { complianceQuestionAnchorId } from '../applicationForm/complianceCards';

import { useGoToComplianceQuestion } from './useGoToComplianceQuestion';

const mountQuestion = (html: string) => {
  const question = document.createElement('div');
  question.id = complianceQuestionAnchorId('q1');
  question.innerHTML = html;
  document.body.appendChild(question);
  return question;
};

const goTo = (uuid: string) => {
  const { result } = renderHook(() =>
    useGoToComplianceQuestion(
      () => true,
      () => undefined,
      () => 'step-compliance',
    ),
  );
  result.current(uuid);
};

describe('useGoToComplianceQuestion', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('focuses a rich text answer, not its toolbar', () => {
    mountQuestion(
      '<button>Bold</button><div contenteditable="true" data-testid="editor"></div>',
    );
    goTo('q1');
    expect(screen.getByTestId('editor')).toHaveFocus();
  });

  it('focuses the answer box before a button that comes first', () => {
    mountQuestion(
      '<button>Pick a file</button><input type="text" data-testid="answer" />',
    );
    goTo('q1');
    expect(screen.getByTestId('answer')).toHaveFocus();
  });

  it('falls back to a button when the question has no input', () => {
    mountQuestion('<button data-testid="add-row">Add row</button>');
    goTo('q1');
    expect(screen.getByTestId('add-row')).toHaveFocus();
  });
});
