import { XIcon } from '@phosphor-icons/react';
import classNames from 'classnames';
import { FunctionComponent, useCallback } from 'react';
import { useDispatch } from 'react-redux';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, usePageBreakpointDown } from 'waldur-ui';

import { clearAllFilters } from './actions';
import { TableFiltersMenu } from './TableFiltersMenu';
import { TableProps } from './types';

interface TableFiltersProps extends Pick<
  TableProps,
  | 'filters'
  | 'formId'
  | 'renderFiltersDrawer'
  | 'filtersStorage'
  | 'hideClearFilters'
  | 'filterPosition'
  | 'setFilter'
  | 'applyFiltersFn'
  | 'selectedSavedFilter'
> {
  table?: TableProps['table'];
}

export const TableFilters: FunctionComponent<TableFiltersProps> = (props) => {
  const dispatch = useDispatch();

  const clearFilters = useCallback(() => {
    dispatch(clearAllFilters(props.table));
    if (props.filterPosition === 'sidebar') {
      props.renderFiltersDrawer(props.filters, props.formId);
    }
    props.applyFiltersFn(true);
  }, [props, dispatch]);

  const isMd = usePageBreakpointDown('md');
  const clearLabel = isMd ? translate('Clear') : translate('Clear filters');

  return props.filterPosition === 'menu' || props.filtersStorage.length > 0 ? (
    <div className="w-full flex flex-wrap gap-3">
      <div
        className={isMd ? 'relative flex grow overflow-x-auto' : 'flex grow'}
      >
        <div
          className={
            isMd
              ? 'flex items-stretch whitespace-nowrap gap-3 w-full'
              : 'flex flex-wrap gap-3 w-full'
          }
        >
          {props.filtersStorage.map((item) => (
            <div
              key={item.name}
              className={classNames(
                'flex items-center font-semibold text-primary text-xs gap-1.5',
                isMd ? 'flex-nowrap' : 'flex-wrap',
              )}
            >
              {item.label}
              {item.component && <item.component />}
            </div>
          ))}
          {/* Hidden on phones, but mounted: its fields give the filters set by
              default or from the URL their label and chip. */}
          <div
            className={props.filterPosition === 'menu' ? 'contents' : 'hidden'}
          >
            <TableFiltersMenu
              table={props.table}
              filters={props.filters}
              formId={props.formId}
              filterPosition={props.filterPosition}
              filtersStorage={props.filtersStorage}
              setFilter={props.setFilter}
              applyFiltersFn={props.applyFiltersFn}
              selectedSavedFilter={props.selectedSavedFilter}
            />
          </div>
        </div>
      </div>
      {!props.hideClearFilters && props.filtersStorage.length > 0 && (
        <div className="self-start text-end">
          <BaseButton
            variant="text-secondary"
            data-testid="table-clear-filters"
            onClick={clearFilters}
            iconNode={<XIcon weight="bold" />}
            label={clearLabel}
            size="sm"
          />
        </div>
      )}
    </div>
  ) : null;
};
