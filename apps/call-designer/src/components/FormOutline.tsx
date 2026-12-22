import {
  Active,
  Announcements,
  closestCorners,
  CollisionDetection,
  DndContext,
  DragEndEvent,
  DragOverEvent,
  Over,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowSquareOutIcon,
  CubeIcon,
  DotsSixVerticalIcon,
  IdentificationCardIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import {
  KeyboardEvent,
  ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { translate } from 'waldur-i18n-runtime';
import { getQuestionTypeOptions } from 'waldur-projects';
import { AppLink, Badge, cn } from 'waldur-ui';

import { callSettingsUrl } from '../links';
import {
  buildOutline,
  containerOf,
  FormQuestion,
  itemsOf,
  layoutOf,
  moveTo,
  OutlineLayout,
  OutlineNode,
  Placement,
  placementsOf,
  ROOT,
  samePlacements,
  sameQuestions,
  stepMove,
} from '../outline';
import { projectDetailsHref } from '../router';

const ITEM_SELECTOR = '[data-outline-item]';
const OUTLINE_SELECTOR = '[data-outline]';

// As waldur-ui draws a selected card.
const SELECTED_CLASSES = 'border-brand ring-2 ring-[var(--bg-brand-subtle)]';

/** Arrow keys, Home and End move between the outline's rows. */
const moveFocus = (event: KeyboardEvent<HTMLButtonElement>) => {
  const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
  if (!keys.includes(event.key)) {
    return;
  }
  const outline = event.currentTarget.closest(OUTLINE_SELECTOR);
  const items = Array.from(
    outline?.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ?? [],
  );
  const index = items.indexOf(event.currentTarget);
  const next = {
    ArrowDown: Math.min(index + 1, items.length - 1),
    ArrowUp: Math.max(index - 1, 0),
    Home: 0,
    End: items.length - 1,
  }[event.key];
  if (items[next]) {
    event.preventDefault();
    items[next].focus();
  }
};

const ROW_CLASSES =
  'w-full rounded-lg border border-secondary bg-primary px-4 py-3 text-start ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 ' +
  'focus-visible:outline-[var(--focus-ring-color)]';

/** A part of the application the portal builds in, not the form's own. */
const BuiltInPart = ({
  icon,
  title,
  description,
  settings,
  inApp = false,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  settings?: string;
  /** The settings are a page of this app, not the portal's. */
  inApp?: boolean;
}) => (
  <li>
    <div
      className={cn(ROW_CLASSES, 'flex items-start gap-3 bg-secondary')}
      data-testid="built-in-part"
    >
      <span className="mt-0.5 text-tertiary" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{title}</span>
          <Badge variant="neutral" size="sm">
            {translate('Built in')}
          </Badge>
        </div>
        <p className="text-sm text-tertiary">{description}</p>
      </div>
      {settings && (
        <AppLink
          to={settings}
          className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand"
        >
          {translate('Settings')}
          {!inApp && <ArrowSquareOutIcon weight="bold" aria-hidden="true" />}
        </AppLink>
      )}
    </div>
  </li>
);

/** The drop target of a section's own list, so an empty one takes a question. */
const SECTION_LIST = 'in:';

/** The list, ROOT or a section, a drag is over. */
const overContainer = (layout: OutlineLayout, over: Over | Active) => {
  const id = String(over.id);
  return id.startsWith(SECTION_LIST)
    ? id.slice(SECTION_LIST.length)
    : containerOf(layout, id);
};

const textOf = (question: FormQuestion) =>
  question.description ||
  (question.question_type === 'section'
    ? translate('Untitled section')
    : translate('No text yet'));

interface ItemProps {
  node: OutlineNode;
  /** The questions of a section, as the outline now holds them. */
  sectionItems?: OutlineNode[];
  conditional: Set<string>;
  selectedUuid?: string;
  onSelect(question: FormQuestion): void;
  typeLabels: Record<string, string>;
  movable: boolean;
  /** A move is being saved: the next one waits for it. */
  saving: boolean;
  /** The row picked up with the keyboard, if any. */
  lifted: string | null;
  onMoveKey(uuid: string, event: KeyboardEvent<HTMLButtonElement>): void;
  onMoveBlur(uuid: string): void;
}

const QuestionBadges = ({
  question,
  conditional,
  typeLabels,
}: Pick<ItemProps, 'conditional' | 'typeLabels'> & {
  question: FormQuestion;
}) => (
  <span className="flex flex-wrap gap-1">
    <Badge variant="neutral" size="sm">
      {typeLabels[question.question_type] ?? question.question_type}
    </Badge>
    {question.required && (
      <Badge variant="warning" size="sm">
        {translate('Required')}
      </Badge>
    )}
    {conditional.has(question.url) && (
      <Badge variant="info" size="sm">
        {translate('Conditional')}
      </Badge>
    )}
    {question.has_answers && (
      <Badge variant="neutral" size="sm">
        {translate('Answered')}
      </Badge>
    )}
  </span>
);

const OutlineItem = (props: ItemProps) => {
  const { node, selectedUuid, onSelect, movable, sectionItems } = props;
  const { question } = node;
  const type = question.question_type;
  const selected = question.uuid === selectedUuid;
  const row = useRef<HTMLButtonElement>(null);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: question.uuid,
    // A group's column is no place to drop a question either.
    disabled: { draggable: !movable || props.saving, droppable: !movable },
  });
  useEffect(() => {
    // A question just added may be far down the form.
    if (selected) {
      row.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [selected]);
  const text = textOf(question);
  const children = sectionItems ?? node.children;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && 'relative z-10 opacity-60')}
    >
      <div className="flex items-stretch gap-2">
        {movable && (
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            data-move-handle={question.uuid}
            aria-pressed={props.lifted === question.uuid}
            onKeyDown={(event) => props.onMoveKey(question.uuid, event)}
            onBlur={() => props.onMoveBlur(question.uuid)}
            aria-label={translate('Move {question}', { question: text })}
            className={cn(
              'flex shrink-0 cursor-grab touch-none items-center rounded-lg px-1 text-quaternary hover:bg-secondary',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring-color)]',
            )}
            data-testid="move-handle"
          >
            <DotsSixVerticalIcon size={20} weight="bold" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          ref={row}
          data-outline-item
          aria-current={selected ? 'true' : undefined}
          onClick={() => onSelect(question)}
          onKeyDown={moveFocus}
          className={cn(
            ROW_CLASSES,
            'flex flex-col gap-1.5 hover:bg-secondary',
            type === 'section' && 'border-brand/40',
            (selected || props.lifted === question.uuid) && SELECTED_CLASSES,
          )}
        >
          <span
            className={cn(
              'wrap-anywhere',
              type === 'section' && 'text-lg font-semibold',
              type === 'title' && 'font-semibold',
              type === 'instructions' && 'line-clamp-2 text-sm text-tertiary',
            )}
          >
            {text}
          </span>
          <QuestionBadges
            question={question}
            conditional={props.conditional}
            typeLabels={props.typeLabels}
          />
        </button>
      </div>
      {type === 'section' && sectionItems ? (
        <SectionList {...props} text={text} items={sectionItems} />
      ) : (
        children.length > 0 && (
          <ol
            className="mt-2 ms-4 flex flex-col gap-2 border-s-2 border-secondary ps-4"
            aria-label={
              type === 'repeating_group'
                ? translate('Columns of {group}', { group: text })
                : translate('Questions of {section}', { section: text })
            }
          >
            {children.map((child) => (
              <OutlineItem
                key={child.question.uuid}
                {...props}
                node={child}
                sectionItems={undefined}
                // A group's columns stay in their group.
                movable={false}
              />
            ))}
          </ol>
        )
      )}
    </li>
  );
};

/** A section's questions, where questions can be dropped, even none yet. */
const SectionList = ({
  items,
  text,
  ...props
}: ItemProps & { items: OutlineNode[]; text: string }) => {
  const { setNodeRef, isOver } = useDroppable({
    id: SECTION_LIST + props.node.question.uuid,
    disabled: !props.movable,
  });
  if (!items.length && !props.movable) {
    return null;
  }
  return (
    <SortableContext
      items={items.map((item) => item.question.uuid)}
      strategy={verticalListSortingStrategy}
    >
      <ol
        ref={setNodeRef}
        className={cn(
          'mt-2 ms-4 flex flex-col gap-2 border-s-2 border-secondary ps-4',
        )}
        aria-label={translate('Questions of {section}', { section: text })}
      >
        {items.map((child) => (
          <OutlineItem
            key={child.question.uuid}
            {...props}
            node={child}
            sectionItems={undefined}
          />
        ))}
        {!items.length && (
          <li
            className={cn(
              'rounded-lg border border-dashed border-secondary px-4 py-3 text-sm text-tertiary',
              isOver && 'border-brand bg-brand-subtle',
            )}
          >
            {translate('No questions in this section yet.')}
          </li>
        )}
      </ol>
    </SortableContext>
  );
};

interface FormOutlineProps {
  /** The call whose form it is; none for a template. */
  callUuid?: string;
  /** The call's application: its built-in parts, around the form's own
   * questions. Needs the call. */
  builtIns?: boolean;
  questions: FormQuestion[];
  /** URLs of the questions shown only under a condition. */
  conditional: Set<string>;
  selectedUuid?: string;
  onSelect(question: FormQuestion): void;
  /**
   * Saves a move, the whole form in its new order, and tells whether it was
   * saved. Without it nothing can be moved. The outline shows the move until
   * it settles: one not saved goes back.
   */
  onReorder?(placements: Placement[]): Promise<boolean>;
}

/**
 * The form in the order it is filled in. With `builtIns`, the application as
 * applicants see it: the built-in project details, the call's form, then the
 * built-in resource requests and team.
 *
 * With `onReorder`, rows move by drag and drop, or from the keyboard with a
 * row's move button: within the form, into a section, between sections and
 * out of one. A section takes its questions along.
 */
export const FormOutline = ({
  callUuid,
  builtIns = false,
  questions,
  conditional,
  selectedUuid,
  onSelect,
  onReorder,
}: FormOutlineProps) => {
  const nodes = useMemo(() => buildOutline(questions), [questions]);
  const saved = useMemo(() => layoutOf(nodes), [nodes]);
  // The layout while a move is dragged or saved; the saved one otherwise.
  const [moving, setMoving] = useState<OutlineLayout | null>(null);
  const layout = moving ?? saved;
  // Announcements read the layout of the moment, not of the last render.
  const current = useRef(layout);
  current.current = layout;
  const movable = Boolean(onReorder);
  const [saving, setSaving] = useState(false);
  // The row picked up with the keyboard, and what to announce.
  const [lifted, setLifted] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  // Read by the blur check after the render it waits for.
  const liftedNow = useRef(lifted);
  liftedNow.current = lifted;

  const typeLabels = useMemo(
    () =>
      Object.fromEntries(
        getQuestionTypeOptions().map((option) => [option.value, option.label]),
      ),
    [],
  );
  const byUuid = useMemo(
    () =>
      new Map(
        nodes
          .flatMap((node) => [node, ...node.children])
          .map((node) => [node.question.uuid, node]),
      ),
    [nodes],
  );
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  // A section lands only among the top-level rows, never in another one.
  const collisionDetection: CollisionDetection = (args) => {
    const id = String(args.active.id);
    if (!(id in current.current.sections)) {
      return closestCorners(args);
    }
    return closestCorners({
      ...args,
      droppableContainers: args.droppableContainers.filter((container) =>
        current.current.root.includes(String(container.id)),
      ),
    });
  };

  /** Where `over` puts the dragged row: its list and its place there. */
  const target = (over: Over) => {
    const from = current.current;
    const container = overContainer(from, over);
    if (!container) {
      return null;
    }
    const items = itemsOf(from, container);
    const overIndex = items.indexOf(String(over.id));
    return {
      container,
      index: overIndex === -1 ? items.length : overIndex,
    };
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) {
      return;
    }
    const from = current.current;
    const id = String(active.id);
    const place = target(over);
    if (!place || place.container === containerOf(from, id)) {
      return;
    }
    setMoving(moveTo(from, id, place.container, place.index));
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    const place = over && target(over);
    return save(
      id,
      place
        ? moveTo(current.current, id, place.container, place.index)
        : current.current,
    );
  };

  /** Saves `next` unless it is the saved layout, showing it until settled. */
  const save = async (uuid: string, next: OutlineLayout) => {
    const placements = placementsOf(next);
    if (samePlacements(placements, placementsOf(saved))) {
      setMoving(null);
      return;
    }
    setMoving(next);
    setSaving(true);
    let stored = false;
    try {
      stored = await onReorder(placements);
    } finally {
      setMoving(null);
      setSaving(false);
    }
    if (!stored) {
      setMessage(
        translate('{question} was not moved. It is back in its place.', {
          question: textOf(byUuid.get(uuid).question),
        }),
      );
    }
  };

  const describe = (uuid: string) => {
    const from = current.current;
    const container = containerOf(from, uuid);
    const items = itemsOf(from, container);
    const values = {
      question: textOf(byUuid.get(uuid).question),
      position: items.indexOf(uuid) + 1,
      count: items.length,
    };
    return container === ROOT
      ? translate(
          '{question} is at position {position} of {count} in the form.',
          values,
        )
      : translate(
          '{question} is at position {position} of {count} in section {section}.',
          { ...values, section: textOf(byUuid.get(container).question) },
        );
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `${translate('Picked up {question}.', {
        question: textOf(byUuid.get(String(active.id)).question),
      })} ${describe(String(active.id))}`,
    onDragOver: ({ active, over }) => {
      if (!over) {
        return undefined;
      }
      const place = target(over);
      if (!place) {
        return undefined;
      }
      const values = {
        question: textOf(byUuid.get(String(active.id)).question),
        position: place.index + 1,
      };
      return place.container === ROOT
        ? translate(
            '{question} moves to position {position} in the form.',
            values,
          )
        : translate(
            '{question} moves to position {position} in section {section}.',
            {
              ...values,
              section: textOf(byUuid.get(place.container).question),
            },
          );
    },
    onDragEnd: ({ active }) =>
      `${translate('Dropped {question}.', {
        question: textOf(byUuid.get(String(active.id)).question),
      })} ${describe(String(active.id))}`,
    onDragCancel: ({ active }) =>
      translate('Moving {question} was canceled. It is back in its place.', {
        question: textOf(byUuid.get(String(active.id)).question),
      }),
  };

  // Keyboard moves step through the outline's own places, a section's
  // included: dnd-kit's keyboard sensor finds the next place by position on
  // the screen, and cannot reach into a section it is a part of.
  const outline = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    // A move into or out of a section draws the row anew: keep it focused.
    if (lifted) {
      outline.current
        ?.querySelector<HTMLElement>(`[data-move-handle="${lifted}"]`)
        ?.focus();
    }
  }, [lifted, layout]);

  const questionText = (uuid: string) => textOf(byUuid.get(uuid).question);

  const cancelMove = (uuid: string) => {
    setLifted(null);
    setMoving(null);
    setMessage(
      translate('Moving {question} was canceled. It is back in its place.', {
        question: questionText(uuid),
      }),
    );
  };

  // A question added or deleted meanwhile, by someone else, ends a move of
  // the form as it was: the server takes only the whole form, as it is.
  useEffect(() => {
    if (!moving || saving || sameQuestions(moving, saved)) {
      return;
    }
    if (lifted && byUuid.has(lifted)) {
      cancelMove(lifted);
    } else {
      // A drag goes on, from the form as it is now.
      setLifted(null);
      setMoving(null);
    }
  }, [saved]);

  const onMoveKey = (uuid: string, event: KeyboardEvent<HTMLButtonElement>) => {
    const pick = event.key === ' ' || event.key === 'Enter';
    if (lifted !== uuid) {
      if (pick && !lifted) {
        event.preventDefault();
        if (saving) {
          return;
        }
        setLifted(uuid);
        setMoving(current.current);
        setMessage(
          `${translate('Picked up {question}.', {
            question: questionText(uuid),
          })} ${describe(uuid)} ${translate(
            'Use the up and down arrow keys to move it, space or enter to drop it, escape to cancel.',
          )}`,
        );
      }
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = stepMove(
        current.current,
        uuid,
        event.key === 'ArrowUp' ? -1 : 1,
      );
      current.current = next;
      setMoving(next);
      setMessage(describe(uuid));
    } else if (pick) {
      event.preventDefault();
      setLifted(null);
      setMessage(
        `${translate('Dropped {question}.', {
          question: questionText(uuid),
        })} ${describe(uuid)}`,
      );
      save(uuid, current.current);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelMove(uuid);
    }
  };

  const onMoveBlur = (uuid: string) => {
    // Focus moves back to the row as it is drawn anew; leaving it otherwise,
    // as with Tab, cancels the move.
    setTimeout(() => {
      const handle = outline.current?.querySelector(
        `[data-move-handle="${uuid}"]`,
      );
      if (liftedNow.current === uuid && document.activeElement !== handle) {
        cancelMove(uuid);
      }
    });
  };

  const itemProps = {
    conditional,
    selectedUuid,
    onSelect,
    typeLabels,
    movable,
    saving,
    lifted,
    onMoveKey,
    onMoveBlur,
  };
  const rows = layout.root.map((uuid) => byUuid.get(uuid)).filter(Boolean);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => setMoving(null)}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: translate(
            'To move it, press space or enter, then the up and down arrow keys, also into or out of a section. Press space or enter again to drop it, or escape to cancel.',
          ),
        },
      }}
    >
      <div
        role="status"
        aria-live="assertive"
        className="sr-only"
        data-testid="move-announcement"
      >
        {message}
      </div>
      <ol
        ref={outline}
        className="flex flex-col gap-2"
        aria-label={
          builtIns
            ? translate('Application form outline')
            : translate('Form outline')
        }
        data-outline
      >
        {builtIns && callUuid && (
          <BuiltInPart
            icon={<IdentificationCardIcon size={20} weight="bold" />}
            title={translate('Project details')}
            description={translate(
              'The project’s title, summary and other details. Which of them applicants give is set in the call.',
            )}
            settings={projectDetailsHref(callUuid)}
            inApp
          />
        )}
        {rows.length ? (
          <SortableContext
            items={layout.root}
            strategy={verticalListSortingStrategy}
          >
            {rows.map((node) => (
              <OutlineItem
                key={node.question.uuid}
                node={node}
                sectionItems={
                  node.question.question_type === 'section'
                    ? (layout.sections[node.question.uuid] ?? [])
                        .map((uuid) => byUuid.get(uuid))
                        .filter(Boolean)
                    : undefined
                }
                {...itemProps}
              />
            ))}
          </SortableContext>
        ) : (
          <li className="rounded-lg border border-dashed border-secondary px-4 py-6 text-center text-tertiary">
            {translate('This form has no questions yet.')}
          </li>
        )}
        {builtIns && callUuid && (
          <>
            <BuiltInPart
              icon={<CubeIcon size={20} weight="bold" />}
              title={translate('Resource requests')}
              description={translate(
                'The resources applicants ask for, from the offerings of the call.',
              )}
              settings={callSettingsUrl(callUuid, 'offerings')}
            />
            <BuiltInPart
              icon={<UsersThreeIcon size={20} weight="bold" />}
              title={translate('Project team')}
              description={translate(
                'The people who will work on the project, and their roles.',
              )}
            />
          </>
        )}
      </ol>
    </DndContext>
  );
};
