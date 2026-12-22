import { describe, expect, it } from 'vitest';

import {
  answerNumber,
  optionNumber,
  sumInputProblem,
  sumOfAnswers,
} from './questionSums';

const hex = (n: number) => n.toString(16).padStart(32, '0');

const score = (n: number, labels = ['0', '2.5', '4.5', '5']) => ({
  uuid: hex(n),
  question_type: 'single_select',
  question_options: labels.map((label, index) => ({
    uuid: hex(100 * n + index),
    label,
  })),
});

describe('optionNumber', () => {
  it('reads a label as the number it stands for', () => {
    expect(optionNumber('4.5')).toBe(4.5);
    expect(optionNumber(' 0 ')).toBe(0);
    expect(optionNumber('Excellent')).toBeUndefined();
    expect(optionNumber('')).toBeUndefined();
  });
});

describe('sumOfAnswers', () => {
  const inputs = [score(1), score(2), score(3)];
  const choose = (question, label) => [
    question.question_options.find((option) => option.label === label).uuid,
  ];

  it('adds the numbers the chosen options stand for', () => {
    const answers = {
      [hex(1)]: choose(inputs[0], '4.5'),
      [hex(2)]: choose(inputs[1], '2.5'),
      [hex(3)]: choose(inputs[2], '5'),
    };
    expect(sumOfAnswers(inputs, (q) => answers[q.uuid])).toBe(12);
  });

  it('counts unanswered inputs as 0 and is empty while none is answered', () => {
    expect(sumOfAnswers(inputs, () => undefined)).toBeUndefined();
    expect(
      sumOfAnswers(inputs, (q) =>
        q.uuid === hex(2) ? choose(inputs[1], '4.5') : null,
      ),
    ).toBe(4.5);
  });

  it('adds numbers and ratings as they are, without float noise', () => {
    const number = { uuid: hex(7), question_type: 'number' };
    const rating = { uuid: hex(8), question_type: 'rating' };
    expect(
      sumOfAnswers([number, rating], (q) => (q === number ? '0.1' : 0.2)),
    ).toBe(0.3);
    expect(answerNumber(number, true)).toBeUndefined();
  });
});

describe('sumInputProblem', () => {
  const total = { uuid: hex(9), question_type: 'number', sum_of: [hex(1)] };
  const questions = [score(1), total];

  it('leaves out what a sum never takes', () => {
    expect(sumInputProblem(total, hex(9), questions)).toBeNull();
    expect(
      sumInputProblem(
        { uuid: hex(5), question_type: 'text_input' },
        hex(9),
        [],
      ),
    ).toBeNull();
    expect(
      sumInputProblem(
        { uuid: hex(5), question_type: 'number', parent: hex(6) },
        hex(9),
        [],
      ),
    ).toBeNull();
  });

  it('says why a listed question cannot be picked', () => {
    expect(
      sumInputProblem(score(4, ['1', 'Not applicable']), hex(9), questions),
    ).toBe('not-a-number-option');
    // The total adds up question 1: question 1 cannot add up the total.
    expect(sumInputProblem(total, hex(1), questions)).toBe('cycle');
    expect(sumInputProblem(score(1), hex(9), questions)).toBeUndefined();
  });
});
