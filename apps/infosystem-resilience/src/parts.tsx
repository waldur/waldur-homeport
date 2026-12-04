import { TrashIcon } from '@phosphor-icons/react';
import { ComponentType, FC, lazy, ReactNode, Suspense } from 'react';
import { formatFilesize, translate } from 'waldur-i18n-runtime';
import {
  Badge,
  formatBooleanValue,
  formatListValue,
  formatProp,
  isEmptyValue,
  LoadingSpinner,
  MenuActionItem,
  SafeMarkdown,
} from 'waldur-ui';

/**
 * The portal pieces the moved DR pages use, built on the shared packages so
 * the pages keep their code: row action items, lazy loading, the property
 * formats they show, and the disabled-step marker of the steps tables.
 */

interface ActionItemProps {
  title: string;
  action: () => void;
  iconNode?: ReactNode;
  disabled?: boolean;
  tooltip?: string;
  className?: string;
}

/** A row action in a menu: the portal's ActionItem. */
export const ActionItem: FC<ActionItemProps> = ({ title, ...rest }) => (
  <MenuActionItem label={title} {...rest} />
);

/** A row action that deletes: the portal's RemovalActionItem. */
export const RemovalActionItem: FC<
  Omit<ActionItemProps, 'iconNode' | 'className'>
> = ({ title, ...rest }) => (
  <MenuActionItem
    label={title}
    iconNode={<TrashIcon weight="bold" />}
    iconColor="danger"
    className="text-danger"
    {...rest}
  />
);

/** A component loaded on first use, with a spinner until it arrives. */
export const lazyComponent = <T,>(
  loader: () => Promise<{ default: ComponentType<T> }>,
) => {
  const Lazy = lazy(loader);
  const Loaded: FC<T> = (props) => (
    <Suspense fallback={<LoadingSpinner />}>
      <Lazy {...(props as any)} />
    </Suspense>
  );
  return Loaded;
};

/** The property formats the DR pages show (the portal's propVal). */
export const propVal = {
  boolean: formatBooleanValue,
  list: formatListValue,
  fileSize: (value: number | string | null | undefined) => {
    if (isEmptyValue(value) || Number.isNaN(Number(value))) return null;
    const text = String(formatFilesize(Number(value), 'B'));
    return formatProp(
      <data value={Number(value)} className="tabular-nums">
        {text}
      </data>,
      text,
    );
  },
  // Markdown: what the DR pages show through it.
  richText: (value: string | null | undefined) =>
    isEmptyValue(value) || !value.trim()
      ? null
      : formatProp(<SafeMarkdown text={value} />, value),
};

/** A disabled step's row in the steps tables. */
export const DISABLED_STEP_ROW_CLASS = 'step-row--disabled';

/** Beside a disabled step's name, in every steps table. */
export const DisabledStepBadge: FC = () => (
  <Badge variant="neutral" size="sm" shape="pill" tone="outline">
    {translate('Disabled')}
  </Badge>
);

/** A uuid as the API writes it, without dashes. */
export const normalizeUuid = (value: unknown) =>
  typeof value === 'string' ? value.replace(/-/g, '').toLowerCase() : '';
