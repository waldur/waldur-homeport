import { ButtonHTMLAttributes, ReactNode } from 'react';

import { SELECTED_CARD_CLASSES } from '../Card/selectedClasses';
import { CheckMark } from '../Check/CheckMark';
import { cn } from '../cn';
import { ModalDialog, useModalHide } from '../Dialog/Modal';
import { IconSquare } from '../IconSquare';

export interface ModeOption {
  key: string;
  title: string;
  description: string;
  /** Shown in the library's grey bordered icon tile (IconSquare). */
  icon?: ReactNode;
}

/** `sm`: the dialog's dense cards; `md`: roomier cards for a page or step. */
export type ModeOptionSize = 'sm' | 'md';

const CARD_SIZE_CLASSES: Record<ModeOptionSize, string> = {
  sm: 'gap-2.5 p-3',
  md: 'gap-3 p-4',
};

export interface ModeOptionCardProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onSelect' | 'onClick' | 'type' | 'children' | 'title'
> {
  option: ModeOption;
  selected: boolean;
  onSelect: (key: string) => void;
  /** Defaults to `sm`, the ModePickerDialog's cards. */
  size?: ModeOptionSize;
}

/**
 * One option card: an icon tile, a title and a description, as a toggle
 * button (aria-pressed) whose pressed state draws the brand border and Select's check mark.
 * Usually laid out by ModeOptionGroup.
 */
export const ModeOptionCard = ({
  option,
  selected,
  onSelect,
  size = 'sm',
  className,
  ...props
}: ModeOptionCardProps) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={() => onSelect(option.key)}
    className={cn(
      'flex items-start rounded-xl border text-left transition-colors',
      CARD_SIZE_CLASSES[size],
      selected ? SELECTED_CARD_CLASSES : 'border-secondary hover:border-brand',
      className,
    )}
    {...props}
  >
    {option.icon && (
      <IconSquare aria-hidden="true" className="shrink-0">
        {option.icon}
      </IconSquare>
    )}
    <span className="flex min-w-0 flex-col gap-1">
      <span className="font-semibold text-primary">{option.title}</span>
      <span className="text-sm text-quaternary">{option.description}</span>
    </span>
    {selected ? (
      // The selected row's check of the library's Select (SelectOption).
      <CheckMark
        aria-hidden="true"
        className="ml-auto mt-1 w-[12px] shrink-0 grow-0 text-brand"
      />
    ) : null}
  </button>
);

export interface ModeOptionGroupProps {
  options: ModeOption[];
  /** `key` of the option currently pressed. */
  value?: string;
  onSelect: (key: string) => void;
  /** Columns from the `sm` breakpoint up; one column below it. Defaults to 2. */
  columns?: 1 | 2;
  /** Accessible name of the group. */
  ariaLabel: string;
  size?: ModeOptionSize;
  className?: string;
  /** A `data-testid` for each card, from its option's key. */
  optionTestId?: (key: string) => string;
}

/**
 * A grid of ModeOptionCards, one of them pressed.
 *
 * The options are toggle buttons (aria-pressed), not a role="radiogroup":
 * each is an action that happens to carry pressed state, and every card stays
 * individually Tab-reachable rather than needing the roving-tabindex
 * arrow-key handling a real radio group would owe its users.
 */
export const ModeOptionGroup = ({
  options,
  value,
  onSelect,
  columns = 2,
  ariaLabel,
  size,
  className,
  optionTestId,
}: ModeOptionGroupProps) => (
  <div
    role="group"
    aria-label={ariaLabel}
    className={cn('grid gap-3', columns === 2 && 'sm:grid-cols-2', className)}
  >
    {options.map((option) => (
      <ModeOptionCard
        key={option.key}
        option={option}
        selected={option.key === value}
        onSelect={onSelect}
        size={size}
        data-testid={optionTestId?.(option.key)}
      />
    ))}
  </div>
);

export interface ModePickerDialogProps {
  resolve: {
    title: string;
    description?: string;
    modes: ModeOption[];
    /** `key` of the mode currently in effect. */
    value?: string;
    /** Called with the picked mode's key; the dialog then closes. */
    onSelect: (key: string) => void;
  };
}

/**
 * The workspace/mode switcher SidebarModeCard opens: every mode the user
 * can work in, as a two-column grid of option cards with the current one
 * marked.
 *
 * Which modes exist, and their copy, are the consumer's — the same
 * division as OrgSwitcher, whose org list its consumer composes. This
 * component owns only the dialog shape and the selected/unselected
 * treatment.
 *
 * A dialog like any other: open it with openDialog / ModalService.open
 * (`size: 'lg'`), and it closes itself once a mode is picked. Activating a
 * card applies the mode and closes the dialog (see ModeOptionGroup).
 */
export const ModePickerDialog = ({
  resolve: { title, description, modes, value, onSelect },
}: ModePickerDialogProps) => {
  const hide = useModalHide();
  return (
    <ModalDialog title={title} subtitle={description}>
      <ModeOptionGroup
        options={modes}
        value={value}
        ariaLabel={title}
        onSelect={(key) => {
          onSelect(key);
          hide?.();
        }}
      />
    </ModalDialog>
  );
};
