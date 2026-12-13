import {
  ArrowSquareOutIcon,
  CubeIcon,
  IdentificationCardIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import { KeyboardEvent, ReactNode, useEffect, useMemo, useRef } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { getQuestionTypeOptions } from 'waldur-projects';
import { AppLink, Badge, cn } from 'waldur-ui';

import { callSettingsUrl } from '../links';
import { buildOutline, FormQuestion, OutlineNode } from '../outline';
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

interface ItemProps {
  node: OutlineNode;
  conditional: Set<string>;
  selectedUuid?: string;
  onSelect(question: FormQuestion): void;
  typeLabels: Record<string, string>;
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
  const { node, selectedUuid, onSelect } = props;
  const { question } = node;
  const type = question.question_type;
  const selected = question.uuid === selectedUuid;
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // A question just added may be far down the form.
    if (selected) {
      row.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [selected]);
  const text =
    question.description ||
    (type === 'section'
      ? translate('Untitled section')
      : translate('No text yet'));
  return (
    <li>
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
          selected && SELECTED_CLASSES,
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
      {node.children.length > 0 && (
        <ol
          className="mt-2 ms-4 flex flex-col gap-2 border-s-2 border-secondary ps-4"
          aria-label={
            type === 'repeating_group'
              ? translate('Columns of {group}', { group: text })
              : translate('Questions of {section}', { section: text })
          }
        >
          {node.children.map((child) => (
            <OutlineItem key={child.question.uuid} {...props} node={child} />
          ))}
        </ol>
      )}
    </li>
  );
};

interface FormOutlineProps {
  callUuid: string;
  /** The application's built-in parts, around the form's own questions. */
  builtIns?: boolean;
  questions: FormQuestion[];
  /** URLs of the questions shown only under a condition. */
  conditional: Set<string>;
  selectedUuid?: string;
  onSelect(question: FormQuestion): void;
}

/**
 * The form in the order it is filled in. With `builtIns`, the application as
 * applicants see it: the built-in project details, the call's form, then the
 * built-in resource requests and team.
 */
export const FormOutline = ({
  callUuid,
  builtIns = false,
  questions,
  conditional,
  selectedUuid,
  onSelect,
}: FormOutlineProps) => {
  const nodes = useMemo(() => buildOutline(questions), [questions]);
  const typeLabels = useMemo(
    () =>
      Object.fromEntries(
        getQuestionTypeOptions().map((option) => [option.value, option.label]),
      ),
    [],
  );
  return (
    <ol
      className="flex flex-col gap-2"
      aria-label={
        builtIns
          ? translate('Application form outline')
          : translate('Form outline')
      }
      data-outline
    >
      {builtIns && (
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
      {nodes.length ? (
        nodes.map((node) => (
          <OutlineItem
            key={node.question.uuid}
            node={node}
            conditional={conditional}
            selectedUuid={selectedUuid}
            onSelect={onSelect}
            typeLabels={typeLabels}
          />
        ))
      ) : (
        <li className="rounded-lg border border-dashed border-secondary px-4 py-6 text-center text-tertiary">
          {translate('This form has no questions yet.')}
        </li>
      )}
      {builtIns && (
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
  );
};
