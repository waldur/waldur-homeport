import { QuestionAdmin } from 'waldur-js-client';

export type FormQuestion = Pick<
  QuestionAdmin,
  | 'uuid'
  | 'url'
  | 'description'
  | 'question_type'
  | 'required'
  | 'order'
  | 'parent'
  | 'section'
  | 'has_answers'
>;

/** One row of the outline, with what sits under it. */
export interface OutlineNode<Q extends FormQuestion = FormQuestion> {
  question: Q;
  /** A section's questions, or a repeating group's columns. */
  children: OutlineNode<Q>[];
}

/** The order applicants see: by the question order, then as stored. */
const sortQuestions = <Q extends FormQuestion>(questions: Q[]): Q[] =>
  questions
    .map((question, index) => ({ question, index }))
    .sort(
      (a, b) =>
        (a.question.order ?? 0) - (b.question.order ?? 0) || a.index - b.index,
    )
    .map(({ question }) => question);

/**
 * The form as applicants see it: sections with their questions, repeating
 * groups with their columns, the rest in between. A question whose section
 * or group is missing is shown at the top level rather than hidden.
 */
export const buildOutline = <Q extends FormQuestion>(
  questions: Q[],
): OutlineNode<Q>[] => {
  const sorted = sortQuestions(questions);
  const byUuid = new Map(sorted.map((question) => [question.uuid, question]));
  const isOfType = (uuid: string | null | undefined, type: string) =>
    Boolean(uuid) && byUuid.get(uuid)?.question_type === type;

  const nodes = new Map<string, OutlineNode<Q>>(
    sorted.map((question) => [question.uuid, { question, children: [] }]),
  );
  const top: OutlineNode<Q>[] = [];
  for (const question of sorted) {
    const node = nodes.get(question.uuid);
    if (isOfType(question.parent, 'repeating_group')) {
      nodes.get(question.parent).children.push(node);
    } else if (
      question.question_type !== 'section' &&
      isOfType(question.section, 'section')
    ) {
      nodes.get(question.section).children.push(node);
    } else {
      top.push(node);
    }
  }
  return top;
};

/** The order to give a question added at the end of the form. */
export const nextOrder = (questions: FormQuestion[]) =>
  questions.reduce((max, question) => Math.max(max, question.order ?? 0), 0) +
  1;
