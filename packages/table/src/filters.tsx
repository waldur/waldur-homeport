import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { FC, ReactNode, useContext, useMemo } from 'react';
import { components, ControlProps, OptionProps } from 'react-select';
import {
  DateField,
  DateTimeField,
  NumberField,
  RangeDateField,
  RangeNumberField,
  SelectField,
  StringField,
  SwitchField,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { AsyncSelect, Checkbox, Radio } from 'waldur-ui';

import {
  facetKey,
  MAX_FACET_LIMIT,
  useHasTableFacets,
  useTableFacet,
} from './facets';
import { TableFilterContext } from './FilterContextProvider';
import { useNormalizeSelectFilterValue } from './normalizeFilterValue';
import { withTableFilter } from './withTableFilter';

// The mobile sheet draws a select filter as a list: a search box over its
// options, always shown and in the flow of the page, each with a checkbox
// (a radio for a single choice). Nothing opens, so nothing covers the rows
// below, and nothing takes focus, which would raise the phone's keyboard.
const SheetSearchControl = ({ children, ...props }: ControlProps) => (
  <components.Control {...props}>
    <MagnifyingGlassIcon
      size={20}
      weight="regular"
      className="me-2 shrink-0 text-quaternary"
    />
    {children}
  </components.Control>
);

const SheetOption = (props: OptionProps) => (
  <components.Option {...props}>
    <span className="flex! items-center gap-2">
      {props.isMulti ? (
        <Checkbox
          size="sm"
          checked={props.isSelected}
          readOnly
          tabIndex={-1}
          aria-hidden="true"
        />
      ) : (
        <Radio
          size="sm"
          checked={props.isSelected}
          readOnly
          tabIndex={-1}
          aria-hidden="true"
        />
      )}
      <span className="text-base text-secondary">{props.children}</span>
    </span>
  </components.Option>
);

const SHEET_SELECT_STYLES = {
  menu: (base) => ({ ...base, position: 'static', marginTop: 16 }),
  // Eight 32px rows, then the list scrolls.
  menuList: (base) => ({ ...base, height: undefined, maxHeight: 256 }),
  // The box shows the choice; no row fill on a touch screen.
  option: (base) => ({
    ...base,
    height: 32,
    paddingInline: 8,
    backgroundColor: 'transparent',
  }),
};

const useSelectFilterLayout = (props) => {
  const sheet = useContext(TableFilterContext).filterPosition === 'sidebar';
  if (!sheet) return {};
  return {
    menuAlwaysOpen: true,
    keepOptionOrder: true,
    autoFocus: false,
    controlShouldRenderValue: false,
    isClearable: false,
    placeholder: translate('Search'),
    components: {
      ...props.components,
      Control: SheetSearchControl,
      Option: SheetOption,
      DropdownIndicator: null,
    },
    styles: { ...SHEET_SELECT_STYLES, ...props.styles },
  };
};

const defaultOptionValue = (option) => option?.value;
const defaultOptionLabel = (option) => option?.label;

/** Shows each option's count after its label in the menu, not in the chip.
 * A filter's own `formatOptionLabel` still draws the label. One wrapping
 * element, an inline flex row: the option clamps its children, and a label
 * that is a block (a project's name and industry flag) keeps the count on
 * its line. */
const countedLabel =
  (counts: Map<string, number>, getValue, getLabel, formatLabel?) =>
  (option, meta): ReactNode => {
    const label = formatLabel ? formatLabel(option, meta) : getLabel(option);
    const count = counts.get(facetKey(getValue(option)));
    if (meta?.context !== 'menu' || count === undefined) return label;
    return (
      <span>
        <span className="inline-flex items-center gap-1">
          {label}
          <span className="text-tertiary">({count})</span>
        </span>
      </span>
    );
  };

/** The options whose value the facet still has, plus the current
 * selection, which must stay visible and removable. */
export const limitToFacet = <T,>(
  options: T[] | undefined,
  counts: Map<string, number>,
  selected: unknown,
  getValue: (option: T) => unknown,
): T[] => {
  const selectedKeys = new Set(
    [selected]
      .flat()
      .filter((value) => value !== null && value !== undefined)
      .map((value) =>
        facetKey(typeof value === 'object' ? getValue(value as T) : value),
      ),
  );
  return (options ?? []).filter((option) => {
    const key = facetKey(getValue(option));
    return counts.has(key) || selectedKeys.has(key);
  });
};

// A value restored from a URL as plain text, for a filter whose options are
// its facet's values and so not known yet.
const rawFacetOption = (raw: string | number) => ({
  value: raw,
  label: String(raw),
});

const defaultFacetOption = (value) => ({
  value: value.value,
  label: value.label,
});

/** The options plus any selected one they lack, so it stays removable. */
const withSelection = <T,>(
  options: T[],
  selected: unknown,
  getValue: (option: T) => unknown,
): T[] => {
  const keys = new Set(options.map((option) => facetKey(getValue(option))));
  const missing = [selected]
    .flat()
    .filter(
      (value) =>
        value !== null &&
        typeof value === 'object' &&
        !keys.has(facetKey(getValue(value as T))),
    ) as T[];
  return [...options, ...missing];
};

/**
 * A select field whose options the table's facet limits. It is what
 * withTableFilter wraps, so the facet is counted only once the filter's field
 * is shown, not when the table registers its filters.
 */
const FacetedSelectField: FC<any> = ({ facet, facetOption, ...props }) => {
  // The select searches only the options it holds, so it asks for all of
  // them, not the first hundred.
  const tableFacet = useTableFacet(facet, MAX_FACET_LIMIT);
  const getValue = props.getOptionValue ?? defaultOptionValue;
  const getLabel = props.getOptionLabel ?? defaultOptionLabel;
  const counts = tableFacet?.counts;
  const values = tableFacet?.facet?.values;
  const selected = props.input?.value;
  const faceted = useMemo(() => {
    if (props.options === undefined) {
      // No fixed options: the facet's values are the options, e.g. a status
      // synced from a service desk that no list in the client could name.
      const toOption = facetOption ?? defaultFacetOption;
      return {
        options: withSelection(
          (values ?? []).map(toOption),
          selected,
          getValue,
        ),
        ...(counts && {
          formatOptionLabel: countedLabel(
            counts,
            getValue,
            getLabel,
            props.formatOptionLabel,
          ),
        }),
      };
    }
    // Until the first count arrives the filter offers every option.
    if (!counts) return {};
    const options =
      typeof props.options === 'function' ? props.options() : props.options;
    return {
      options: limitToFacet(options, counts, selected, getValue),
      formatOptionLabel: countedLabel(
        counts,
        getValue,
        getLabel,
        props.formatOptionLabel,
      ),
    };
    // getValue/getLabel/facetOption are usually inline; their behaviour does
    // not change.
  }, [counts, values, props.options, props.formatOptionLabel, selected]);
  return <SelectField {...props} {...faceted} />;
};

/** An async select field listing the table's facet instead of loadOptions. */
const FacetedAsyncSelectField: FC<any> = ({ facet, facetOption, ...props }) => {
  const tableFacet = useTableFacet(facet);
  const getValue = props.getOptionValue ?? defaultOptionValue;
  const getLabel = props.getOptionLabel ?? defaultOptionLabel;
  const toOption = facetOption ?? defaultFacetOption;
  const faceted = tableFacet && {
    loadOptions: async (search: string) => ({
      options: (await tableFacet.loadValues(search ?? '')).map(toOption),
      hasMore: false,
    }),
    // Reload the menu when the table's filters or search change; loadOptions
    // itself waits for the first count.
    cacheUniqs: [tableFacet.cacheKey, ...(props.cacheUniqs ?? [])],
    ...(tableFacet.counts && {
      formatOptionLabel: countedLabel(
        tableFacet.counts,
        getValue,
        getLabel,
        props.formatOptionLabel,
      ),
    }),
  };
  return <AsyncSelect {...props} {...faceted} />;
};

const AutonomousSelectFilter = withTableFilter(SelectField);
const AutonomousFacetedSelectFilter = withTableFilter(FacetedSelectField);

/**
 * `facet` names the table's facet (see `./facets`) whose values limit the
 * options; without it, or on a table with no `facets`, every option shows.
 * Without `options`, the facet's values are the options, built with
 * `facetOption` (default `{ value, label }`).
 */
export const SelectFilter: FC<any> = ({ facet, facetOption, ...props }) => {
  const hasFacets = useHasTableFacets();
  const faceted = !!facet && hasFacets;
  useNormalizeSelectFilterValue(
    props.name,
    !!props.isMulti,
    props.options,
    faceted && props.options === undefined ? rawFacetOption : undefined,
  );
  const layout = useSelectFilterLayout(props);
  const Filter = faceted
    ? AutonomousFacetedSelectFilter
    : AutonomousSelectFilter;
  return (
    <Filter
      variant="tableFilter"
      {...props}
      {...layout}
      {...(faceted && { facet, facetOption })}
    />
  );
};

const AutonomousAsyncSelectFilter = withTableFilter(AsyncSelect);
const AutonomousFacetedAsyncSelectFilter = withTableFilter(
  FacetedAsyncSelectField,
);

/**
 * `facet` names the table's facet whose values replace `loadOptions`;
 * `facetOption` turns a facet value into this filter's option shape
 * (see `facetOption()` in `./facets`).
 */
export const AsyncSelectFilter: FC<any> = ({
  facet,
  facetOption,
  ...props
}) => {
  useNormalizeSelectFilterValue(props.name, !!props.isMulti);
  const layout = useSelectFilterLayout(props);
  const hasFacets = useHasTableFacets();
  const faceted = !!facet && hasFacets;
  const Filter = faceted
    ? AutonomousFacetedAsyncSelectFilter
    : AutonomousAsyncSelectFilter;
  return (
    <Filter
      variant="tableFilter"
      {...props}
      {...layout}
      {...(faceted && { facet, facetOption })}
    />
  );
};

export const BooleanFilter = withTableFilter(SwitchField, {
  passLabelToControl: true,
});

const AutonomousStringFilter = withTableFilter(StringField);
// The mobile sheet draws a text filter as a search box.
export const StringFilter: typeof AutonomousStringFilter = (props) => {
  const { filterPosition } = useContext(TableFilterContext);
  return (
    <AutonomousStringFilter
      icon={
        filterPosition === 'sidebar' ? (
          <MagnifyingGlassIcon weight="regular" className="text-quaternary" />
        ) : undefined
      }
      {...props}
    />
  );
};

// The date filters open their calendar as soon as the filter is picked,
// the way SelectFilter/AsyncSelectFilter show their menu (`variant=
// "tableFilter"`): choosing the filter already says "I want to pick a
// date". Every entry point mounts the field only then — the "Add filter"
// row once opened, the column flyout once shown, the mobile accordion row
// once expanded — so this never fires for filters nobody opened.
// The mobile sheet keeps a date field closed until it is tapped: its
// calendar would cover the rows below.
const useAutoOpen = () =>
  useContext(TableFilterContext).filterPosition !== 'sidebar';

const AutonomousDateFilter = withTableFilter(DateField);
export const DateFilter: typeof AutonomousDateFilter = (props) => (
  <AutonomousDateFilter autoOpen={useAutoOpen()} {...props} />
);

const AutonomousDateTimeFilter = withTableFilter(DateTimeField);
/** @public */
export const DateTimeFilter: typeof AutonomousDateTimeFilter = (props) => (
  <AutonomousDateTimeFilter autoOpen={useAutoOpen()} {...props} />
);

/** @public */
export const NumberFilter = withTableFilter(NumberField);

export const NumberRangeFilter = withTableFilter(RangeNumberField);

const AutonomousDateRangeFilter = withTableFilter(RangeDateField);
export const DateRangeFilter: typeof AutonomousDateRangeFilter = (props) => (
  <AutonomousDateRangeFilter autoOpen={useAutoOpen()} {...props} />
);
