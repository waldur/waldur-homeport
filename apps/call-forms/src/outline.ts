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
  | 'hidden_from_applicant'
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

/**
 * The order to give a question added at the end of the form. It stays last
 * after a move made while it is being added, which numbers the questions
 * from 1 up.
 */
export const nextOrder = (questions: FormQuestion[]) =>
  questions.reduce(
    (max, question) => Math.max(max, question.order ?? 0),
    questions.length,
  ) + 1;

/** Where a top-level question goes: its place, and its section or none. */
export interface Placement {
  uuid: string;
  section: string | null;
}

/**
 * What can be moved, and where it is: the top-level rows, and the questions
 * of each section. A repeating group's columns move with their group.
 */
export interface OutlineLayout {
  root: string[];
  sections: Record<string, string[]>;
}

export const ROOT = 'root';

export const layoutOf = (nodes: OutlineNode[]): OutlineLayout => ({
  root: nodes.map((node) => node.question.uuid),
  sections: Object.fromEntries(
    nodes
      .filter((node) => node.question.question_type === 'section')
      .map((node) => [
        node.question.uuid,
        node.children.map((child) => child.question.uuid),
      ]),
  ),
});

/** The list that holds `uuid`: ROOT, or the section it is in. */
export const containerOf = (layout: OutlineLayout, uuid: string) => {
  if (layout.root.includes(uuid)) {
    return ROOT;
  }
  return Object.keys(layout.sections).find((section) =>
    layout.sections[section].includes(uuid),
  );
};

export const itemsOf = (layout: OutlineLayout, container: string) =>
  container === ROOT ? layout.root : (layout.sections[container] ?? []);

/**
 * `layout` with `uuid` moved to `index` of `container`. A section stays at
 * the top level, as sections do not nest.
 */
export const moveTo = (
  layout: OutlineLayout,
  uuid: string,
  container: string,
  index: number,
): OutlineLayout => {
  const from = containerOf(layout, uuid);
  if (!from || (uuid in layout.sections && container !== ROOT)) {
    return layout;
  }
  const lists: Record<string, string[]> = {
    [ROOT]: [...layout.root],
    ...Object.fromEntries(
      Object.entries(layout.sections).map(([key, items]) => [key, [...items]]),
    ),
  };
  if (!lists[container]) {
    return layout;
  }
  lists[from] = lists[from].filter((item) => item !== uuid);
  const target = lists[container];
  target.splice(Math.max(0, Math.min(index, target.length)), 0, uuid);
  const { [ROOT]: root, ...sections } = lists;
  return { root, sections };
};

/**
 * The order applicants see, as the reorder request lists it: each section
 * followed by its questions.
 */
export const placementsOf = (layout: OutlineLayout): Placement[] =>
  layout.root.flatMap((uuid) => [
    { uuid, section: null },
    ...(layout.sections[uuid] ?? []).map((child) => ({
      uuid: child,
      section: uuid,
    })),
  ]);

/** Whether two layouts hold the same questions, wherever they are. */
export const sameQuestions = (a: OutlineLayout, b: OutlineLayout) => {
  const uuids = (layout: OutlineLayout) =>
    placementsOf(layout)
      .map((placement) => placement.uuid)
      .sort();
  const left = uuids(a);
  const right = uuids(b);
  return (
    left.length === right.length &&
    left.every((uuid, index) => uuid === right[index])
  );
};

export const samePlacements = (a: Placement[], b: Placement[]) =>
  a.length === b.length &&
  a.every(
    (item, index) =>
      item.uuid === b[index].uuid && item.section === b[index].section,
  );

/** `questions` as they will be once `placements` is saved. */
export const applyPlacements = <Q extends FormQuestion>(
  questions: Q[],
  placements: Placement[],
): Q[] => {
  const placed = new Map(
    placements.map((placement, index) => [
      placement.uuid,
      { order: index + 1, section: placement.section },
    ]),
  );
  return questions.map((question) =>
    placed.has(question.uuid)
      ? { ...question, ...placed.get(question.uuid) }
      : question,
  );
};

/**
 * Every place `uuid` can be moved to, in the order the outline shows them:
 * each gap between the top-level rows and, for a question, each gap in each
 * section, an empty one included. A keyboard move steps through them.
 */
const slotsFor = (layout: OutlineLayout, uuid: string) => {
  const isSection = uuid in layout.sections;
  const root = layout.root.filter((item) => item !== uuid);
  const slots: Array<{ container: string; index: number }> = [];
  root.forEach((item, index) => {
    slots.push({ container: ROOT, index });
    if (!isSection && item in layout.sections) {
      const members = layout.sections[item].filter((member) => member !== uuid);
      for (let position = 0; position <= members.length; position++) {
        slots.push({ container: item, index: position });
      }
    }
  });
  slots.push({ container: ROOT, index: root.length });
  return slots;
};

/** `layout` with `uuid` one place up (`step` -1) or down (`step` 1). */
export const stepMove = (
  layout: OutlineLayout,
  uuid: string,
  step: 1 | -1,
): OutlineLayout => {
  const container = containerOf(layout, uuid);
  const index = itemsOf(layout, container).indexOf(uuid);
  const slots = slotsFor(layout, uuid);
  const current = slots.findIndex(
    (slot) => slot.container === container && slot.index === index,
  );
  const next = slots[current + step];
  return next ? moveTo(layout, uuid, next.container, next.index) : layout;
};
