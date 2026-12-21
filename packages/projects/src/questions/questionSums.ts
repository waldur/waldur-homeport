import { toHexUuid } from './groupColumnRules';

/** The types a sum adds up, as the server takes them. */
const SUM_INPUT_TYPES = ['number', 'rating', 'single_select'];

interface SumCandidate {
  uuid: string;
  question_type?: string;
  parent?: string | null;
  sum_of?: string[];
  question_options?: ReadonlyArray<{ label: string }>;
}

/** The number an option's label stands for: "4.5" is 4.5. */
export const optionNumber = (label: unknown): number | undefined => {
  if (typeof label !== 'string' || label.trim() === '') return undefined;
  const value = Number(label.trim());
  return Number.isFinite(value) ? value : undefined;
};

/** Why ``candidate`` cannot be added up by the sum ``sumUuid`` of
 * ``questions``, or undefined when it can; null when it is not offered at
 * all (another type, a repeating group's question, the sum itself). */
export const sumInputProblem = (
  candidate: SumCandidate,
  sumUuid: string | undefined,
  questions: ReadonlyArray<SumCandidate>,
): 'not-a-number-option' | 'cycle' | null | undefined => {
  if (!SUM_INPUT_TYPES.includes(candidate.question_type)) return null;
  if (candidate.parent) return null;
  const own = toHexUuid(sumUuid);
  if (own && toHexUuid(candidate.uuid) === own) return null;
  if (
    candidate.question_type === 'single_select' &&
    (candidate.question_options || []).some(
      (option) => optionNumber(option.label) === undefined,
    )
  ) {
    return 'not-a-number-option';
  }
  if (own) {
    // Its own inputs, and theirs, must not lead back to the sum.
    const byUuid = new Map(questions.map((q) => [toHexUuid(q.uuid), q]));
    const seen = new Set<string>();
    const queue = [toHexUuid(candidate.uuid)];
    while (queue.length) {
      const current = queue.pop();
      if (current === own) return 'cycle';
      if (!current || seen.has(current)) continue;
      seen.add(current);
      for (const input of byUuid.get(current)?.sum_of || []) {
        queue.push(toHexUuid(input));
      }
    }
  }
  return undefined;
};

interface SummedQuestion {
  uuid: string;
  question_type: string;
  question_options?: ReadonlyArray<{ uuid: string; label: string }>;
}

/** What an answer to an input of a sum adds to it, as the server counts it;
 * undefined when it adds nothing. */
export const answerNumber = (
  question: SummedQuestion,
  answer: unknown,
): number | undefined => {
  if (answer === null || answer === undefined || answer === '') {
    return undefined;
  }
  if (question.question_type === 'single_select') {
    const chosen = toHexUuid(Array.isArray(answer) ? answer[0] : answer);
    const option = (question.question_options || []).find(
      (candidate) => toHexUuid(candidate.uuid) === chosen,
    );
    return option ? optionNumber(option.label) : undefined;
  }
  if (typeof answer === 'boolean') return undefined;
  const value = Number(answer);
  return Number.isFinite(value) ? value : undefined;
};

/** The sum of ``inputs`` for ``answerOf`` (an input's answer): unanswered
 * inputs count as 0, and there is none while no input is answered. */
export const sumOfAnswers = (
  inputs: ReadonlyArray<SummedQuestion>,
  answerOf: (question: SummedQuestion) => unknown,
): number | undefined => {
  const numbers = inputs
    .map((question) => answerNumber(question, answerOf(question)))
    .filter((value) => value !== undefined);
  if (!numbers.length) return undefined;
  // Counted in tenths of thousandths, so that 0.1 + 0.2 shows as 0.3.
  const scale = 10_000;
  return (
    numbers.reduce((total, value) => total + Math.round(value * scale), 0) /
    scale
  );
};
