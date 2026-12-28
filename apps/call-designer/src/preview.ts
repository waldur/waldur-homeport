import { QuestionAdmin, QuestionDependency } from 'waldur-js-client';
import {
  ChecklistQuestion,
  ChecklistQuestionForm,
  DependencyInfo,
  questionInitialValues,
  readsAnotherForm,
} from 'waldur-projects';

import { applyPlacing, placeAt } from './outline';

/** The key an unsaved question goes by in the preview. */
export const DRAFT_UUID = 'draft';

/** A question as the applicant's form reads it (the proposal's checklist):
 * its options, its conditions, and a repeating group's columns under it. */
export interface PreviewQuestion extends ChecklistQuestion {
  url?: string;
  order?: number;
  section?: string | null;
  parent?: string | null;
  dependencies_info: DependencyInfo | null;
  question_options: Array<{ uuid: string; label: string }>;
  children?: PreviewQuestion[];
}

/** Whether an answer given in another form, an earlier step's, shows the
 * question or one of its group's columns. */
export const dependsOnEarlierAnswer = (question: PreviewQuestion): boolean =>
  Boolean(question.dependencies_info?.conditions.some(readsAnotherForm)) ||
  Boolean(question.children?.some(dependsOnEarlierAnswer));

/** The settings panel's question as it stands, saved or not. */
export interface Draft {
  /** The stored question it edits; none for one being added. */
  question?: QuestionAdmin;
  values: ChecklistQuestionForm;
  /** Where the editor puts it among its rows, from 1 (its Question order):
   * the others move to make room, as when it is saved. */
  position?: number;
}

/** The field a question's answer is held in, as on the proposal form. */
export const previewFieldName = (question: { uuid: string }) =>
  `compliance_${question.uuid}`;

interface Condition {
  depends_on_question: string;
  operator?: string;
  required_answer_value?: unknown;
}

const byOrder = <Q extends { order?: number }>(questions: Q[]) =>
  questions
    .map((question, index) => ({ question, index }))
    .sort(
      (a, b) =>
        (a.question.order ?? 0) - (b.question.order ?? 0) || a.index - b.index,
    )
    .map(({ question }) => question);

/** The editor's options as answers name them: a kept option by its stored
 * UUID (the editor saves options by position), a new one by a key of its
 * own. */
const draftOptions = (draft: Draft) =>
  (draft.values.options ?? []).map((label, index) => ({
    uuid:
      draft.question?.question_options?.[index]?.uuid ??
      draft.values.option_keys?.[index] ??
      `${DRAFT_UUID}-option-${index}`,
    label,
  }));

/**
 * The form's questions as applicants get them, with the open question's
 * unsaved settings in place of its stored ones (or added, when it is new):
 * conditions as `dependencies_info`, and a repeating group's columns as its
 * `children` rather than questions of their own. In the order applicants
 * see them.
 */
export const buildPreviewQuestions = (
  questions: QuestionAdmin[],
  conditions: QuestionDependency[],
  draft?: Draft,
): PreviewQuestion[] => {
  const draftUuid = draft ? (draft.question?.uuid ?? DRAFT_UUID) : undefined;
  const draftUrl = draft?.question?.url ?? DRAFT_UUID;
  const stored = questions.filter((question) => question.uuid !== draftUuid);
  const byUrl = new Map(questions.map((question) => [question.url, question]));

  const conditionsOf = new Map<string, Condition[]>();
  for (const condition of conditions) {
    const list = conditionsOf.get(condition.question) ?? [];
    list.push(condition);
    conditionsOf.set(condition.question, list);
  }
  if (draft) {
    conditionsOf.set(draftUrl, draft.values.conditions ?? []);
  }
  const describe = (url: string) =>
    url === draftUrl ? draft?.values.description : byUrl.get(url)?.description;
  const uuidOf = (url: string) =>
    url === draftUrl ? draftUuid : byUrl.get(url)?.uuid;

  const dependenciesInfo = (
    url: string,
    logic: string | undefined,
  ): DependencyInfo | null => {
    const list = (conditionsOf.get(url) ?? []).filter(
      (condition) => condition.depends_on_question && condition.operator,
    );
    if (!list.length) {
      return null;
    }
    return {
      logic: logic === 'or' ? 'or' : 'and',
      conditions: list.map((condition) => ({
        question_uuid: uuidOf(condition.depends_on_question),
        question_description: describe(condition.depends_on_question) ?? '',
        operator: condition.operator,
        required_value: condition.required_answer_value,
        // Another form's answer cannot be tried here: taken as met, so that
        // the question can be seen at all.
        ...(uuidOf(condition.depends_on_question) ? {} : { is_met: true }),
      })),
    };
  };

  // The open question where its editor puts it, and the others moved to
  // make room, as saving it will.
  let placedOrders: Map<string, number> | undefined;
  if (draft && Number.isFinite(draft.position)) {
    const opened = draft.question;
    const now = questions.find((question) => question.uuid === draftUuid);
    const target = {
      uuid: draftUuid,
      question_type: draft.values.question_type,
      section:
        now &&
        opened &&
        (draft.values.section ?? null) === (opened.section ?? null)
          ? (now.section ?? null)
          : (draft.values.section ?? null),
      parent: draft.values.parent ?? null,
    };
    placedOrders = new Map(
      applyPlacing(
        questions,
        target,
        placeAt(questions, target, draft.position),
      ).map((question) => [question.uuid, question.order]),
    );
  }

  const all: PreviewQuestion[] = stored.map((question) => ({
    ...question,
    order: placedOrders?.get(question.uuid) ?? question.order,
    description: question.description ?? '',
    question_type: question.question_type,
    question_options: question.question_options ?? [],
    dependencies_info: dependenciesInfo(
      question.url,
      question.dependency_logic_operator,
    ),
  }));
  if (draft) {
    const { values } = draft;
    // A move in the outline leaves the editor as it was: the question's
    // place is where it is stored, unless the editor changed it.
    const opened = draft.question;
    const now = questions.find((question) => question.uuid === draftUuid);
    const order =
      placedOrders?.get(draftUuid) ??
      (now && opened && values.order === opened.order
        ? now.order
        : values.order);
    const section =
      now && opened && (values.section ?? null) === (opened.section ?? null)
        ? (now.section ?? null)
        : (values.section ?? null);
    // The form drops an emptied field from its values: every setting the
    // editor holds comes from them, so a cleared one shows as none rather
    // than as the stored value.
    const settings = draft.question
      ? Object.fromEntries(
          Object.keys(
            questionInitialValues({
              ...draft.question,
              question_options: draft.question.question_options ?? [],
            }),
          ).map((name) => [name, values[name] ?? null]),
        )
      : {};
    all.push({
      ...draft.question,
      ...settings,
      ...values,
      // A condition switched off, or under Required, is not saved.
      ...(values.required || !values.required_when
        ? { required_when_question: null }
        : {}),
      uuid: draftUuid,
      url: draftUrl,
      description: values.description ?? '',
      question_type: values.question_type,
      order,
      section,
      parent: values.parent ?? null,
      question_options: draftOptions(draft),
      dependencies_info: dependenciesInfo(
        draftUrl,
        values.dependency_logic_operator,
      ),
    } as PreviewQuestion);
  }

  const sorted = byOrder(all);
  const groups = new Set(
    sorted
      .filter((question) => question.question_type === 'repeating_group')
      .map((question) => question.uuid),
  );
  return sorted
    .filter((question) => !groups.has(question.parent))
    .map((question) =>
      groups.has(question.uuid)
        ? {
            ...question,
            children: sorted.filter((child) => child.parent === question.uuid),
          }
        : question,
    );
};

/**
 * What the preview of a question shows (as UUIDs of `questions`): the
 * question, a whole section or repeating group when one is chosen (the
 * group, when one of its columns is), the questions whose answers show it
 * or make it required and the section it is in, and the questions its
 * answers show in turn.
 * So an answer tried in the preview shows and hides what depends on it.
 */
export const previewScope = (
  questions: PreviewQuestion[],
  selectedUuid: string,
): Set<string> => {
  const byUuid = new Map(
    questions.map((question) => [question.uuid, question]),
  );
  const groupOf = new Map(
    questions.flatMap((question) =>
      (question.children ?? []).map((child) => [child.uuid, question] as const),
    ),
  );
  const root = groupOf.get(selectedUuid) ?? byUuid.get(selectedUuid);
  if (!root) {
    return new Set();
  }
  const scope = new Set<string>([root.uuid]);
  if (root.question_type === 'section') {
    questions
      .filter((question) => question.section === root.uuid)
      .forEach((question) => scope.add(question.uuid));
  }

  // The conditions of a question and of its group's columns.
  const conditionsOf = (question: PreviewQuestion) => [
    ...(question.dependencies_info?.conditions ?? []),
    ...(question.children ?? []).flatMap(
      (child) => child.dependencies_info?.conditions ?? [],
    ),
  ];

  // What shows the chosen part: the questions its conditions name, and
  // the section it is in, with what shows those.
  const shown = [...scope];
  const leadsTo = new Set<string>();
  // The answer that makes the chosen part required, to be tried too.
  for (const question of [root, ...(root.children ?? [])]) {
    const uuid = question.required_when_question;
    if (uuid && byUuid.has(uuid) && !scope.has(uuid) && !leadsTo.has(uuid)) {
      leadsTo.add(uuid);
      shown.push(uuid);
    }
  }
  while (shown.length) {
    const question = byUuid.get(shown.pop());
    if (!question) continue;
    const parents = [
      ...conditionsOf(question).map((condition) => condition.question_uuid),
      question.section,
    ];
    for (const uuid of parents) {
      if (uuid && byUuid.has(uuid) && !leadsTo.has(uuid) && !scope.has(uuid)) {
        leadsTo.add(uuid);
        shown.push(uuid);
      }
    }
  }

  // What the chosen part shows, a section with its questions, and in turn
  // what those show.
  const answered = [...scope];
  while (answered.length) {
    const uuid = answered.pop();
    for (const question of questions) {
      if (
        !scope.has(question.uuid) &&
        conditionsOf(question).some(
          (condition) => condition.question_uuid === uuid,
        )
      ) {
        scope.add(question.uuid);
        answered.push(question.uuid);
        if (question.question_type === 'section') {
          questions
            .filter((item) => item.section === question.uuid)
            .forEach((item) => {
              if (!scope.has(item.uuid)) {
                scope.add(item.uuid);
                answered.push(item.uuid);
              }
            });
        }
      }
    }
  }
  leadsTo.forEach((uuid) => scope.add(uuid));
  return scope;
};

/** The question the preview is of: the group of a chosen column. */
export const previewRoot = (
  questions: PreviewQuestion[],
  selectedUuid: string,
) =>
  questions.find(
    (question) =>
      question.uuid === selectedUuid ||
      question.children?.some((child) => child.uuid === selectedUuid),
  );
