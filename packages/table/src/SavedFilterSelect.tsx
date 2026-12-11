import {
  CaretDownIcon,
  CheckIcon,
  FunnelIcon,
  TrashIcon,
  XIcon,
} from '@phosphor-icons/react';
import classNames from 'classnames';
import { FC, useCallback, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { components, OptionProps } from 'react-select';
import { translate } from 'waldur-i18n-runtime';
import { useNotify } from 'waldur-notifications';
import { BaseButton, SelectOption, WindowedSelect } from 'waldur-ui';

import {
  clearAllFilters,
  selectSavedFilter,
  setFilter,
  setSavedFilters,
} from './actions';
import {
  selectSelectedSavedFilter,
  selectTableSavedFilters,
} from './selectors';
import { TableFilterService, TableFiltersGroup } from './TableFilterService';
import { TableProps, TablesRootState } from './types';
import { getSavedFiltersKey } from './utils';

const Control = (props) => (
  <components.Control {...props}>
    <FunnelIcon
      size={20}
      weight="regular"
      className="ms-1 me-2 text-quaternary shrink-0"
    />
    {props.children}
  </components.Control>
);

// The sheet's icons are drawn in the regular weight.
const DropdownIndicator = (props) => (
  <components.DropdownIndicator {...props}>
    <CaretDownIcon size={20} weight="regular" />
  </components.DropdownIndicator>
);

const ClearIndicator = (props) => (
  <components.ClearIndicator {...props}>
    <XIcon size={16} weight="regular" />
  </components.ClearIndicator>
);

// Each saved filter deletes from its own row. A touch screen has no
// hover, so there the button always shows, at the 44px tap size.
const ListOption: FC<OptionProps & { remove; touch?: boolean }> = (props) => (
  <SelectOption {...props}>
    {/* The select's own check goes before the bin, in a slot every row
        keeps, so the bins line up. */}
    <div
      className={classNames(
        'flex! items-center gap-2',
        props.touch && '[&~[data-select-check]]:hidden',
      )}
    >
      <span className="grow min-w-0 truncate">{props.children}</span>
      {props.touch && (
        <span className="flex w-4 shrink-0">
          {props.isSelected && (
            <CheckIcon size={16} weight="bold" className="text-brand" />
          )}
        </span>
      )}
      <BaseButton
        iconNode={<TrashIcon weight="bold" />}
        tooltip={translate('Delete filter')}
        onClick={(e) => props.remove(e, props.data)}
        variant="text-danger"
        size={props.touch ? 'lg' : 'sm'}
        className={classNames(
          'shrink-0',
          props.touch
            ? '-my-3 -me-3'
            : 'opacity-0 transition-opacity duration-200 ease-[ease] in-[[data-slot=select-option]:hover]:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100',
        )}
      />
    </div>
  </SelectOption>
);

interface SavedFilterSelectProps {
  table: string;
  formId: string;
  filterPosition?: TableProps['filterPosition'];
  onSelect?(): void;
}

export const SavedFilterSelect = ({
  table,
  formId,
  filterPosition,
  onSelect,
}: SavedFilterSelectProps) => {
  const dispatch = useDispatch();
  const { showErrorResponse, showSuccess } = useNotify();

  const key = useMemo(() => getSavedFiltersKey(table, formId), [table, formId]);

  useEffect(() => {
    dispatch(setSavedFilters(table, TableFilterService.list(key).reverse()));
  }, [table, key, dispatch]);

  const list = useSelector((state: TablesRootState) =>
    selectTableSavedFilters(state, table),
  );
  const selected = useSelector((state: TablesRootState) =>
    selectSelectedSavedFilter(state, table),
  );

  const applySavedFilter = useCallback(
    (value: TableFiltersGroup | null) => {
      dispatch(clearAllFilters(table));
      if (value) {
        Object.entries(value.values).forEach(([name, val]) => {
          dispatch(
            setFilter(table, {
              name,
              value: val,
              label: null,
              component: null,
            }),
          );
        });
      }
      dispatch(setSavedFilters(table, TableFilterService.list(key).reverse()));
      dispatch(selectSavedFilter(table, value));
    },
    [table, key, dispatch],
  );

  const setSelected = useCallback(
    (value: TableFiltersGroup) => {
      const deselect = selected && value?.id === selected.id;
      const next = value && !deselect ? value : null;
      applySavedFilter(next);
      if (next && onSelect) onSelect();
    },
    [applySavedFilter, onSelect, selected],
  );

  // Deletes at once and offers Undo: the list lives in this browser, so
  // putting it back is exact and a confirmation would only slow people down.
  const remove = useCallback(
    (e, item: TableFiltersGroup) => {
      e.stopPropagation();
      const before = TableFilterService.list(key);
      const wasSelected = selected?.id === item.id;
      try {
        TableFilterService.remove(key, item);
      } catch (error) {
        showErrorResponse(error, translate('Unable to remove the filter.'));
        return;
      }
      if (wasSelected) {
        applySavedFilter(null);
      } else {
        dispatch(
          setSavedFilters(table, TableFilterService.list(key).reverse()),
        );
      }
      showSuccess(translate('Filter deleted'), undefined, {
        actions: [
          {
            label: translate('Undo'),
            primary: true,
            onClick: () => {
              TableFilterService.replaceAll(key, before);
              if (wasSelected) {
                applySavedFilter(item);
              } else {
                dispatch(setSavedFilters(table, [...before].reverse()));
              }
            },
          },
        ],
      });
    },
    [
      key,
      table,
      selected,
      applySavedFilter,
      dispatch,
      showSuccess,
      showErrorResponse,
    ],
  );

  return (
    <div>
      <WindowedSelect
        value={selected}
        onChange={setSelected}
        placeholder={translate('Select saved filter')}
        getOptionLabel={(option) => option.title}
        getOptionValue={(option) => option.id}
        options={list || []}
        isClearable={true}
        noOptionsMessage={() => translate('No saved filter')}
        {...(filterPosition === 'menu' ? { variant: 'tableFilter' } : {})}
        components={
          filterPosition === 'menu'
            ? {
                Option: (props) => <ListOption {...props} remove={remove} />,
              }
            : {
                Control,
                Option: (props) => (
                  <ListOption {...props} remove={remove} touch />
                ),
                DropdownIndicator,
                ClearIndicator,
              }
        }
      />
    </div>
  );
};
