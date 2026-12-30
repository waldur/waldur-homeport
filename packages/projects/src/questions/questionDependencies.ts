import { isEmptyObject, isEqual } from 'es-toolkit';
import type { DependencyLogicOperatorEnum } from 'waldur-js-client';

export interface DependencyCondition {
  /**
   * The question this condition depends on. A backend that predates it sends
   * only the description, which need not be unique.
   */
  question_uuid?: string;
  /** The parent question's label, for display. */
  question_description: string;
  operator: string;
  required_value: unknown;
  /**
   * Whether a condition on a question of another form, an earlier step's, is
   * met: the server decides, as this form does not hold that answer, and
   * sends no more about it. Null for a question of this form.
   */
  is_met?: boolean | null;
}

/** Whether a condition names a question of another form (see is_met). */
export const readsAnotherForm = (condition: DependencyCondition) =>
  typeof condition.is_met === 'boolean';

export interface DependencyInfo {
  logic: DependencyLogicOperatorEnum;
  conditions: DependencyCondition[];
}

/**
 * Compare two answers by value, as the backend does. Select answers are
 * stored as arrays whose order means nothing, so they are compared as sets;
 * the form holds a single-select answer as a bare value, so it is wrapped.
 */
const valuesEqual = (a: unknown, b: unknown): boolean => {
  if (!Array.isArray(a) && !Array.isArray(b)) {
    return isEqual(a, b);
  }
  const left = Array.isArray(a) ? a : [a];
  const right = Array.isArray(b) ? b : [b];
  const has = (list: unknown[], value: unknown) =>
    list.some((item) => isEqual(item, value));
  return (
    left.every((value) => has(right, value)) &&
    right.every((value) => has(left, value))
  );
};

/** Whether an answer contains any of the values, as the backend checks
 * `contains`: a list answer holds one, a text answer has one in it. */
const containsAny = (answerValue: unknown, requiredValue: unknown) =>
  (Array.isArray(requiredValue) ? requiredValue : [requiredValue]).some(
    (value) =>
      Array.isArray(answerValue)
        ? answerValue.includes(value)
        : String(answerValue).includes(String(value)),
  );

/**
 * Evaluate if a dependency condition is met based on current form values
 */
export const evaluateCondition = (
  condition: DependencyCondition,
  answerValue: unknown,
): boolean => {
  const { operator, required_value } = condition;

  // No answer means condition is not met; a cleared multi-select is not sent
  // to the backend, so it is no answer either
  if (
    answerValue === undefined ||
    answerValue === null ||
    answerValue === '' ||
    (Array.isArray(answerValue) && answerValue.length === 0)
  ) {
    return false;
  }

  switch (operator) {
    case 'equals':
      return valuesEqual(answerValue, required_value);
    case 'not_equals':
      return !valuesEqual(answerValue, required_value);
    case 'in':
      // Check if answerValue contains any of the values in required_value array
      if (Array.isArray(required_value)) {
        if (Array.isArray(answerValue)) {
          // Multi-select: check if any selected value is in the required values
          return answerValue.some((val) => required_value.includes(val));
        } else {
          // Single value: check if it's in the required values
          return required_value.includes(answerValue);
        }
      }
      return false;
    case 'not_in':
      // Check if answerValue does not contain any of the values in required_value array
      if (Array.isArray(required_value)) {
        if (Array.isArray(answerValue)) {
          return !answerValue.some((val) => required_value.includes(val));
        } else {
          return !required_value.includes(answerValue);
        }
      }
      return true;
    case 'contains':
      return containsAny(answerValue, required_value);
    case 'not_contains':
      return !containsAny(answerValue, required_value);
    case 'greater_than':
      return Number(answerValue) > Number(required_value);
    case 'less_than':
      return Number(answerValue) < Number(required_value);
    case 'not_empty':
      // As the backend: blank text and {} are no answer, while false and 0 are
      if (typeof answerValue === 'string') return answerValue.trim() !== '';
      return !isEmptyObject(answerValue);
    default:
      return valuesEqual(answerValue, required_value);
  }
};

/**
 * Evaluates if all dependencies are met for showing a question
 * @param depInfo - The dependency information from the question
 * @param answerOf - The current answer to the question a condition depends on
 * @param isParentVisible - Whether the question a condition depends on is shown;
 *   a hidden question's answer meets no condition. Use getVisibleQuestions to
 *   check a whole checklist.
 * @returns true if the question should be visible, false otherwise
 */
export const evaluateQuestionVisibility = (
  depInfo: DependencyInfo | null | undefined,
  answerOf: (condition: DependencyCondition) => unknown,
  isParentVisible: (condition: DependencyCondition) => boolean = () => true,
): boolean => {
  // No dependencies = always visible
  if (!depInfo || !depInfo.conditions?.length) {
    return true;
  }

  const results = depInfo.conditions.map((condition) =>
    readsAnotherForm(condition)
      ? condition.is_met
      : evaluateCondition(condition, answerOf(condition)) &&
        isParentVisible(condition),
  );

  // Apply logic operator
  return depInfo.logic === 'or'
    ? results.some(Boolean)
    : results.every(Boolean);
};

/** What makes a question required, always or only under a condition. */
export interface ConditionallyRequired {
  required?: boolean;
  /** The question whose answer makes this one required, by UUID. */
  required_when_question?: string | null;
  required_when_operator?: string | null;
  required_when_value?: unknown;
}

/** The condition that makes a question required, as a dependency condition;
 * null for a question required always or never. */
export const requiredWhenCondition = (
  question: ConditionallyRequired | null | undefined,
): DependencyCondition | null =>
  question?.required_when_question
    ? {
        question_uuid: question.required_when_question,
        question_description: '',
        operator: question.required_when_operator || '',
        required_value: question.required_when_value,
      }
    : null;

/**
 * Whether a question must be answered for the form's current answers: it is
 * required always, or the answer its condition names meets it while that
 * question is itself shown, as the backend decides it. Without
 * `meetsDependencies` a condition is never met.
 */
export const isRequiredNow = (
  question: ConditionallyRequired | null | undefined,
  meetsDependencies?: DependencyCheck,
): boolean => {
  if (question?.required) return true;
  const condition = requiredWhenCondition(question);
  return Boolean(
    condition && meetsDependencies?.({ logic: 'and', conditions: [condition] }),
  );
};

interface QuestionWithDependencies {
  uuid: string;
  description?: string | null;
  dependencies_info?: unknown;
  /** The section the question is shown under. */
  section?: string | null;
}

// The API sends UUIDs as hex; compare them in one form whatever the source.
const normalizeUuid = (uuid: string) => uuid.replace(/-/g, '').toLowerCase();

/**
 * Whether a question's dependencies are met for the current form values: its
 * conditions hold, and each question a condition names is shown itself.
 */
export type DependencyCheck = (
  depInfo: DependencyInfo | null | undefined,
) => boolean;

/**
 * Which of `questions` are shown for the current form values, and a check of
 * the same rules for a question its conditions may name but that is not
 * among them: a question of a repeating group, which may depend on a
 * top-level question of its checklist. Hiding a question also hides those
 * that depend on it, whatever answer it kept, and hiding a section hides the
 * questions in it, as the backend does.
 *
 * A condition finds its parent question by UUID. Only a condition without one,
 * from a backend that predates it, falls back to the parent's description,
 * which picks the last question with that label.
 */
const getVisibility = <Q extends QuestionWithDependencies>(
  questions: Q[],
  fieldNameOf: (question: NoInfer<Q>) => string,
  formValues: Record<string, any>,
) => {
  const byUuid = new Map(questions.map((q) => [normalizeUuid(q.uuid), q]));
  const byDescription = new Map(questions.map((q) => [q.description, q]));
  const parentOf = (condition: DependencyCondition): Q | undefined =>
    condition.question_uuid
      ? byUuid.get(normalizeUuid(condition.question_uuid))
      : byDescription.get(condition.question_description);

  const visible = new Map<Q, boolean>();
  const meetsDependencies: DependencyCheck = (depInfo) =>
    evaluateQuestionVisibility(
      depInfo,
      (condition) => {
        const parent = parentOf(condition);
        return parent ? formValues[fieldNameOf(parent)] : undefined;
      },
      (condition) => {
        const parent = parentOf(condition);
        return parent !== undefined && isVisible(parent);
      },
    );
  const isVisible = (question: Q): boolean => {
    if (!visible.has(question)) {
      visible.set(question, false); // a dependency cycle hides its questions
      let shown = meetsDependencies(
        question.dependencies_info as DependencyInfo | null | undefined,
      );
      const section = question.section
        ? byUuid.get(normalizeUuid(question.section))
        : null;
      if (shown && section) {
        shown = isVisible(section);
      }
      // Recorded only now, so a loop through the section reads it hidden
      // whichever question is checked first.
      visible.set(question, shown);
    }
    return visible.get(question);
  };
  return { isVisible, meetsDependencies };
};

/** The questions shown for the current form values (see getVisibility). */
export const getVisibleQuestions = <Q extends QuestionWithDependencies>(
  questions: Q[],
  fieldNameOf: (question: NoInfer<Q>) => string,
  formValues: Record<string, any>,
): Q[] => {
  const { isVisible } = getVisibility(questions, fieldNameOf, formValues);
  return questions.filter(isVisible);
};

/**
 * The check of a question's dependencies on `questions` for the current form
 * values (see getVisibility). A repeating group's questions are checked with
 * it: their conditions name top-level questions, so one is shown or hidden
 * in every row at once.
 */
export const getDependencyCheck = <Q extends QuestionWithDependencies>(
  questions: Q[],
  fieldNameOf: (question: NoInfer<Q>) => string,
  formValues: Record<string, any>,
): DependencyCheck =>
  getVisibility(questions, fieldNameOf, formValues).meetsDependencies;
