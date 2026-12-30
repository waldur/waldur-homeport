import { QuestionAdmin } from 'waldur-js-client';

export type FormQuestion = Pick<
  QuestionAdmin,
  | 'uuid'
  | 'url'
  | 'description'
  | 'question_type'
  | 'required'
  | 'required_when_question'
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

/** What decides where a question is listed. */
export type PlacedQuestion = Pick<
  FormQuestion,
  'uuid' | 'question_type' | 'section' | 'parent'
>;

/** A question not stored yet is listed after the rest of its rows. */
const LAST = Number.MAX_SAFE_INTEGER;

/** `questions` with `target` placed as it is now: in place of its stored
 * self, or added after the rest. */
const including = <Q extends FormQuestion>(
  questions: Q[],
  target: PlacedQuestion,
): FormQuestion[] =>
  questions.some((question) => question.uuid === target.uuid)
    ? questions.map((question) =>
        question.uuid === target.uuid ? { ...question, ...target } : question,
      )
    : [...questions, { ...target, order: LAST } as FormQuestion];

const isColumn = (questions: FormQuestion[], target: PlacedQuestion) =>
  Boolean(target.parent) &&
  questions.some(
    (question) =>
      question.uuid === target.parent &&
      question.question_type === 'repeating_group',
  );

/**
 * The rows `target` is numbered among, in the order shown: its repeating
 * group's columns, its section's questions, or the top-level rows.
 */
const siblingsOf = (questions: FormQuestion[], target: PlacedQuestion) => {
  const all = including(questions, target);
  if (isColumn(all, target)) {
    return sortQuestions(
      all.filter((question) => question.parent === target.parent),
    ).map((question) => question.uuid);
  }
  const layout = layoutOf(buildOutline(all));
  return itemsOf(layout, containerOf(layout, target.uuid));
};

/**
 * The place `target` is shown at among its rows, from 1: what the editor's
 * Question order shows. A question not stored yet is placed last.
 */
export const positionOf = (questions: FormQuestion[], target: PlacedQuestion) =>
  siblingsOf(questions, target).indexOf(target.uuid) + 1;

/** What putting a question at a place among its rows changes: the form's
 * layout, or the order of its group's columns. */
export type Placing =
  | { kind: 'layout'; placements: Placement[] }
  | { kind: 'columns'; orders: Array<{ uuid: string; order: number }> };

/** The index of `position` (from 1); past the end goes last. */
const indexOf = (position: number) =>
  Number.isFinite(position) ? Math.max(0, Math.trunc(position) - 1) : LAST;

/**
 * `target` put at `position` among its rows, the others moving to make room:
 * the whole layout, numbered from 1 when saved, or the columns of its group
 * whose order changes.
 */
export const placeAt = (
  questions: FormQuestion[],
  target: PlacedQuestion,
  position: number,
): Placing => {
  const all = including(questions, target);
  if (isColumn(all, target)) {
    const columns = siblingsOf(all, target).filter(
      (uuid) => uuid !== target.uuid,
    );
    columns.splice(Math.min(indexOf(position), columns.length), 0, target.uuid);
    const stored = new Map(all.map((question) => [question.uuid, question]));
    return {
      kind: 'columns',
      orders: columns
        .map((uuid, index) => ({ uuid, order: index + 1 }))
        .filter(({ uuid, order }) => stored.get(uuid).order !== order),
    };
  }
  const layout = layoutOf(buildOutline(all));
  return {
    kind: 'layout',
    placements: placementsOf(
      moveTo(
        layout,
        target.uuid,
        containerOf(layout, target.uuid),
        indexOf(position),
      ),
    ),
  };
};

/** `questions` as they will be once `placing` is saved, `target` among
 * them as it is placed. */
export const applyPlacing = <Q extends FormQuestion>(
  questions: Q[],
  target: PlacedQuestion,
  placing: Placing,
): FormQuestion[] => {
  const all = including(questions, target);
  if (placing.kind === 'layout') {
    return applyPlacements(all, placing.placements);
  }
  const orders = new Map(
    placing.orders.map(({ uuid, order }) => [uuid, order]),
  );
  return all.map((question) =>
    orders.has(question.uuid)
      ? { ...question, order: orders.get(question.uuid) }
      : question,
  );
};
