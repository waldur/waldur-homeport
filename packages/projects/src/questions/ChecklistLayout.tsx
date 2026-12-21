import { Fragment, ReactNode, useContext } from 'react';
import { cn, FormText, PropertyItem, PropertyList } from 'waldur-ui';

import { isDisplayOnlyQuestionType } from './questionTypes';
import { FormQuestionsContext } from './SumAnswerField';

export interface LayoutQuestion {
  uuid?: string;
  description?: string | null;
  user_guidance?: string | null;
  question_type?: string;
  /** The section the question is shown under. */
  section?: string | null;
}

export interface LayoutBlock<Q> {
  question: Q;
  /** A section's questions, in form order; empty for anything else. */
  members: Q[];
}

/**
 * The questions in display order, each section with its questions under it.
 * A question whose section is not in the list (a hidden one) stands alone.
 */
export const arrangeBySection = <Q extends LayoutQuestion>(
  questions: Q[],
): LayoutBlock<Q>[] => {
  const sections = new Set(
    questions.filter((q) => q.question_type === 'section').map((q) => q.uuid),
  );
  const members = new Map<string, Q[]>();
  const blocks: LayoutBlock<Q>[] = [];
  for (const question of questions) {
    if (question.section && sections.has(question.section)) {
      members.set(question.section, [
        ...(members.get(question.section) || []),
        question,
      ]);
    } else {
      blocks.push({ question, members: [] });
    }
  }
  return blocks.map((block) => ({
    ...block,
    members: members.get(block.question.uuid) || [],
  }));
};

/** A title, instructions or section heading as the respondent reads it. */
const ChecklistLayoutElement = ({ question }: { question: LayoutQuestion }) => {
  const guidance = question.user_guidance ? (
    <FormText as="div" variant="muted" className="mb-3">
      {question.user_guidance}
    </FormText>
  ) : null;
  if (question.question_type === 'title') {
    return (
      <div className="mt-2 mb-4 wrap-anywhere" data-testid="checklist-title">
        <h4 className="mb-1">{question.description}</h4>
        {guidance}
      </div>
    );
  }
  if (question.question_type === 'section') {
    return (
      <div
        className="mt-6 mb-4 pb-2 border-b border-secondary wrap-anywhere"
        data-testid="checklist-section"
      >
        <h5 className="mb-1">{question.description}</h5>
        {guidance}
      </div>
    );
  }
  return (
    <div className="mb-4 wrap-anywhere" data-testid="checklist-instructions">
      <p className="mb-1 whitespace-pre-line text-secondary">
        {question.description}
      </p>
      {guidance}
    </div>
  );
};

/**
 * A form's visible questions with its titles, instructions and sections laid
 * out around them; ``renderQuestion`` draws each question that takes an
 * answer. A section with nothing to show under its heading is left out.
 */
export const ChecklistQuestionList = <Q extends LayoutQuestion>({
  questions,
  renderQuestion,
}: {
  questions: Q[];
  renderQuestion: (question: Q) => ReactNode;
}) => {
  const formQuestions = useContext(FormQuestionsContext);
  const render = (question: Q) =>
    isDisplayOnlyQuestionType(question.question_type) ? (
      <ChecklistLayoutElement key={question.uuid} question={question} />
    ) : (
      <Fragment key={question.uuid}>{renderQuestion(question)}</Fragment>
    );
  return (
    // A sum finds its inputs among the form's questions, unless the list
    // is only part of a form that says what its questions are.
    <FormQuestionsContext.Provider value={formQuestions ?? (questions as any)}>
      {arrangeBySection(questions).map(({ question, members }) => {
        if (question.question_type !== 'section') {
          return render(question);
        }
        if (!members.length && !question.user_guidance) {
          return null;
        }
        return (
          <section key={question.uuid} aria-label={question.description}>
            <ChecklistLayoutElement question={question} />
            {members.length > 0 && (
              <div className="ps-4 border-s-2 border-secondary">
                {members.map(render)}
              </div>
            )}
          </section>
        );
      })}
    </FormQuestionsContext.Provider>
  );
};

/**
 * A form's answers to read: a section's under its heading, a title heading
 * the answers after it, in a section too. A heading with no answers under it
 * is left out, and so are instructions: they speak to whoever fills the form
 * in. ``renderAnswer`` draws the value of one answer. ``nested``: the answers
 * are under a heading of the page's, so their titles are drawn quieter.
 */
export const ChecklistAnswerList = <Q extends LayoutQuestion>({
  questions,
  renderAnswer,
  nested = false,
}: {
  questions: Q[];
  renderAnswer: (question: Q) => ReactNode;
  nested?: boolean;
}) => {
  const isAnswerable = (question: Q) =>
    !isDisplayOnlyQuestionType(question.question_type);
  const draw = (list: Q[], TitleTag: 'h5' | 'h6'): ReactNode[] => {
    const parts: ReactNode[] = [];
    let run: Q[] = [];
    let title: Q | undefined;
    // A title waits for the answers it heads, loose or in a section.
    const add = (answers: ReactNode) => {
      if (title) {
        parts.push(
          <TitleTag
            key={title.uuid}
            className={cn(
              'mb-0 wrap-anywhere',
              // Quieter than the heading of the section it is in.
              TitleTag === 'h6' && 'text-sm font-medium text-quaternary',
            )}
            data-testid="checklist-title"
          >
            {title.description}
          </TitleTag>,
        );
        title = undefined;
      }
      parts.push(answers);
    };
    const endRun = () => {
      if (run.length) {
        add(
          <PropertyList key={`run-${run[0].uuid}`}>
            {run.map((question) => (
              <PropertyItem
                key={question.uuid}
                label={question.description}
                value={renderAnswer(question)}
              />
            ))}
          </PropertyList>,
        );
        run = [];
      }
    };
    for (const { question, members } of arrangeBySection(list)) {
      if (question.question_type === 'section') {
        endRun();
        if (members.some(isAnswerable)) {
          add(
            <section key={question.uuid} aria-label={question.description}>
              <h6 className="mb-3 pb-2 border-b border-secondary text-sm font-medium text-secondary wrap-anywhere">
                {question.description}
              </h6>
              <div className="flex flex-col gap-4">{draw(members, 'h6')}</div>
            </section>,
          );
        }
      } else if (question.question_type === 'title') {
        endRun();
        title = question;
      } else if (isAnswerable(question)) {
        run.push(question);
      }
    }
    endRun();
    return parts;
  };
  return (
    <div className="flex flex-col gap-6">
      {draw(questions, nested ? 'h6' : 'h5')}
    </div>
  );
};
