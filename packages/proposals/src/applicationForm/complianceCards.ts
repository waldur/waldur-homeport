import { translate } from 'waldur-i18n-runtime';
import {
  arrangeBySection,
  ChecklistQuestion,
  DependencyCheck,
  getDependencyCheck,
  getVisibleQuestions,
  isDisplayOnlyQuestionType,
  isRequiredNow,
} from 'waldur-projects';

import {
  complianceFieldName,
  getMissingComplianceAnswers,
} from '../stepForm/answers';

/** The step of a form without sections, and the start of every card's id. */
export const COMPLIANCE_STEP = 'step-compliance';

/** The element around a compliance question on the form, to go to it. */
export const complianceQuestionAnchorId = (uuid: string) =>
  `compliance-question-${uuid}`;

export const isComplianceStep = (id: string) => id.startsWith(COMPLIANCE_STEP);

/**
 * What one card of the call's form is made of, whatever the answers: a
 * section with its questions, or a run of questions outside any section.
 */
export interface CompliancePart {
  id: string;
  /** None for a run of questions outside any section. */
  section?: ChecklistQuestion;
  items: ChecklistQuestion[];
}

/** A card of the call's form, as the current answers show it. */
export interface ComplianceCard {
  id: string;
  title: string;
  subtitle?: string;
  /** What is shown under the header, in form order. */
  items: ChecklistQuestion[];
  /** Nothing to answer: kept out of Progress. */
  textOnly: boolean;
  required: boolean;
  completed: boolean;
  /** The rules a repeating group's questions are shown by. */
  meetsDependencies: DependencyCheck;
  /** Every question of the form shown, in whichever card: a sum's inputs
   * may be in another. */
  formQuestions: ChecklistQuestion[];
}

const isAnswerable = (question: ChecklistQuestion) =>
  !isDisplayOnlyQuestionType(question.question_type);

/**
 * The parts of a form that has sections, in form order. Undefined for a form
 * without any, which is shown as one card.
 */
export const getComplianceParts = (
  questions?: ChecklistQuestion[] | null,
): CompliancePart[] | undefined => {
  if (!questions?.some((question) => question.question_type === 'section')) {
    return undefined;
  }
  const parts: CompliancePart[] = [];
  let run: CompliancePart | undefined;
  for (const { question, members } of arrangeBySection(questions)) {
    const id = `${COMPLIANCE_STEP}-${question.uuid}`;
    if (question.question_type === 'section') {
      parts.push({ id, section: question, items: members });
      run = undefined;
    } else if (run) {
      run.items.push(question);
    } else {
      run = { id, items: [question] };
      parts.push(run);
    }
  }
  return parts;
};

/** The step showing a question: its card, or the form's single one.
 * Undefined for a question that is on none of the cards. */
export const getQuestionStep = (
  parts: CompliancePart[] | undefined,
  uuid: string,
): string | undefined =>
  parts
    ? parts.find((part) => part.items.some((item) => item.uuid === uuid))?.id
    : COMPLIANCE_STEP;

/** A card's header and what is shown under it. */
export interface TitledPart {
  id: string;
  title: string;
  subtitle?: string;
  /** In form order, without the title or section the header shows. */
  items: ChecklistQuestion[];
}

/**
 * The parts with something to show, each with its card's header. A run of
 * questions outside any section is titled by the title it starts with, else
 * by the form's name; a title used twice gets "(continued)" the second time.
 */
export const titleComplianceParts = (
  parts: CompliancePart[],
  isShown: (question: ChecklistQuestion) => boolean,
  formName: string,
): TitledPart[] => {
  const titles = new Set<string>();
  return parts.flatMap(({ id, section, items }) => {
    if (section && !isShown(section)) return [];
    const shown = items.filter(isShown);
    const heading =
      section ??
      (shown[0]?.question_type === 'title' ? shown.shift() : undefined);
    const subtitle = heading?.user_guidance || undefined;
    // A title is worth a card on its own, a section's heading is not.
    if (!shown.length && !subtitle && (section || !heading)) return [];

    const name = heading?.description || formName;
    const title = titles.has(name)
      ? translate('{title} (continued)', { title: name })
      : name;
    titles.add(name);
    return { id, title, subtitle, items: shown };
  });
};

/**
 * The cards of a form with sections for the current answers, titled as
 * titleComplianceParts says. A card with a refused answer (`errors`, see
 * answerErrors) is not completed.
 */
export const getComplianceCards = (
  parts: CompliancePart[],
  questions: ChecklistQuestion[],
  values: Record<string, unknown>,
  formName: string,
  errors?: Record<string, unknown>,
): ComplianceCard[] => {
  const formQuestions = getVisibleQuestions(
    questions,
    complianceFieldName,
    values,
  );
  const visible = new Set(formQuestions);
  const meetsDependencies = getDependencyCheck(
    questions,
    complianceFieldName,
    values,
  );
  const missing = new Set(
    getMissingComplianceAnswers(questions, values, errors).map(
      ({ uuid }) => uuid,
    ),
  );

  return titleComplianceParts(
    parts,
    (question) => visible.has(question),
    formName,
  ).map(({ id, title, subtitle, items: shown }) => {
    const answerable = shown.filter(isAnswerable);
    const required = answerable.some((question) =>
      isRequiredNow(question, meetsDependencies),
    );
    return {
      id,
      title,
      subtitle,
      items: shown,
      textOnly: !answerable.length,
      required,
      // An optional card never reads as done.
      completed:
        required && !answerable.some((question) => missing.has(question.uuid)),
      meetsDependencies,
      formQuestions,
    };
  });
};
