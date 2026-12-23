import {
  CaretDownIcon,
  MagnifyingGlassIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import {
  ClearIndicatorProps,
  components,
  ControlProps,
  DropdownIndicatorProps,
  MultiValueProps,
  OptionProps,
} from 'react-select';
import { translate } from 'waldur-i18n-runtime';

import { Checkbox } from '../Check';
import { CheckMark } from '../Check/CheckMark';
import { Tag } from '../Tag';
import { Tooltip } from '../Tooltip';

import { hasCustomSingleValue } from './slots';

// The input is react-select's own, marked with its data-slot: Input has no
// `innerProps`, and passes other props on to the <input>. aria-busy tells
// assistive tech, and end-to-end tests, that the options are still loading.
export const SelectInput = (props: any) => (
  <components.Input
    {...props}
    data-slot="select-input"
    aria-busy={props.selectProps?.isLoading || undefined}
  />
);

export const FilterSelectClearIndicator = (props: ClearIndicatorProps) => {
  return (
    <components.ClearIndicator {...props}>
      <XIcon size={20} weight="bold" />
    </components.ClearIndicator>
  );
};

export const SelectDropdownIndicator = (props: DropdownIndicatorProps) => (
  <components.DropdownIndicator {...props}>
    <CaretDownIcon size={20} weight="bold" />
  </components.DropdownIndicator>
);

export const FilterSelectControl = ({ children, ...props }: ControlProps) => (
  <components.Control {...props}>
    {!(
      props.hasValue && hasCustomSingleValue(props.selectProps.components)
    ) && (
      <MagnifyingGlassIcon
        size={20}
        weight="bold"
        // `me-2.5`, not `ms-2.5 me-2.5`: the icon-to-border gap now comes from
        // `control`'s own `px-[11px]` in tailwindStyles.ts (that padding
        // has to apply unconditionally there, since this icon doesn't
        // always render — see the condition above and that comment), so
        // a left margin here would double it up again the same way
        // `control`'s own left padding once did. `me-2.5` still supplies the
        // icon-to-text gap — the legacy structure got that from
        // the value container's own left padding
        // (~10px), but this migration's
        // `valueContainer` classNames carry no padding of their own.
        // Confirmed live: the old deployment's icon-to-text gap measures
        // ~10px, matching `me-2.5`.
        className="text-[var(--input-icon)] me-2.5"
      />
    )}
    {children}
  </components.Control>
);

/**
 * react-select's Option plus, on a single-select's selected row, a check at
 * the end. The default Option of every single-select (see composeComponents);
 * a custom Option keeps the check by rendering this instead of react-select's
 * `components.Option`. Multi-select rows show a Checkbox instead.
 */
export const SelectOption = ({ children, ...props }: OptionProps<any, any>) => (
  <components.Option {...props}>
    {children}
    {!props.isMulti && props.isSelected && (
      <CheckMark
        data-select-check=""
        className="w-[12px] shrink-0 grow-0 text-brand"
      />
    )}
  </components.Option>
);

export const MultiSelectOption = (props) => {
  return (
    <components.Option {...props}>
      {/* A visual only: react-select's option is the control. Same box as
          every other checkbox (16px, brand-600 fill, 4px radius). */}
      <Checkbox
        size="sm"
        checked={props.isSelected}
        readOnly
        tabIndex={-1}
        aria-hidden="true"
      />
      {/* children, not label: react-select passes formatOptionLabel's
          rendering of the option here, as for a single-select row. */}
      <label className="cursor-pointer">{props.children}</label>
    </components.Option>
  );
};
/**
 * "Remove <option>" for a multi-select value's remove button. Some selects
 * return an element from `getOptionLabel`, which cannot be put in a string,
 * so those fall back to plain "Remove".
 */
export const getRemoveLabel = (optionLabel: unknown) =>
  typeof optionLabel === 'string' || typeof optionLabel === 'number'
    ? translate('Remove {value}', { value: optionLabel })
    : translate('Remove');

export const MultiSelectValue = (props: MultiValueProps) => (
  // A Tag is a flex row, so a bare text child wraps onto a second line and
  // doubles the control's height in a narrow select. Truncate it instead; the
  // values that do not fit already collapse into a `+N` tag with a tooltip.
  <Tag
    onClear={props.removeProps.onClick}
    clearLabel={getRemoveLabel(props.selectProps.getOptionLabel(props.data))}
    // `min-w-0` lets the tag shrink below its text width, so the `+N` tag
    // after it stays inside the control instead of being clipped.
    className="max-w-full min-w-0"
  >
    <span className="truncate">{props.children}</span>
  </Tag>
);

export const MultiSelectLimitedValueContainer = ({
  valuesLimit,
  ...props
}: any) => {
  const tooltipId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  // react-select passes [placeholder or values, input]. Render that same
  // shape whether or not anything is selected: if the input moves to another
  // child slot, React remounts it, and the focused <input> is removed without
  // react-select seeing a blur, so its menu stays open after focus has moved.
  const [values, ...otherChildren] = props.children;
  const allValues = Array.isArray(values) ? values : [];
  const [fitting, setFitting] = useState(allValues.length);

  // As many chips as fit the control's width, measured on a hidden copy;
  // the rest collapse into the `+N` tag (the copy's last child).
  useLayoutEffect(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;
    const update = () => {
      const gap = parseFloat(getComputedStyle(container).columnGap) || 0;
      const [plus, ...chips] = Array.from(
        measure.children as HTMLCollectionOf<HTMLElement>,
      ).reverse();
      // 8px left for the input's caret; no layout (a test DOM) shows all.
      const room = container.clientWidth - 8;
      let count = chips.length;
      let used = chips.reduce((sum, chip) => sum + chip.offsetWidth + gap, 0);
      while (count > 1 && used > room) {
        used -= chips[chips.length - count].offsetWidth + gap;
        if (count === chips.length) used += plus.offsetWidth + gap;
        count--;
      }
      setFitting(room > 0 ? count : chips.length);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, [allValues.length]);

  const shown =
    allValues.length < 2
      ? allValues.length
      : Math.min(fitting, valuesLimit ?? allValues.length);
  const hiddenValues = allValues.slice(shown);
  const displayValues = Array.isArray(values) ? values.slice(0, shown) : values;

  return (
    // `!`: react-select's own unlayered `flex-wrap: wrap` beats the plain
    // utility, and a wrapped row makes the control grow as values are picked.
    <components.ValueContainer
      {...props}
      innerProps={{ ...props.innerProps, ref: containerRef }}
      className="flex-nowrap!"
    >
      {displayValues}

      {hiddenValues.length > 0 && (
        <Tooltip
          id={tooltipId}
          label={hiddenValues.map((child) => child.props?.children).join(', ')}
        >
          <div className="inline-block shrink-0">
            <Tag>+{hiddenValues.length}</Tag>
          </div>
        </Tooltip>
      )}

      {otherChildren}

      {allValues.length > 1 && (
        <div
          ref={measureRef}
          aria-hidden
          className="pointer-events-none invisible absolute top-0 left-0 flex w-max *:shrink-0"
        >
          {allValues}
          <Tag>+{allValues.length}</Tag>
        </div>
      )}
    </components.ValueContainer>
  );
};
