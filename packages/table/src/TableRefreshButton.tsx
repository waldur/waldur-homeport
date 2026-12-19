import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { FunctionComponent } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, type ButtonSize } from 'waldur-ui';

import { Sorting } from './types';

export const LoadingSpinner: FunctionComponent<{ size?: ButtonSize }> = ({
  size = 'lg',
}) => (
  <BaseButton
    iconNode={
      <span className="animation-spin" data-slot="spinner">
        <ArrowsClockwiseIcon weight="bold" />
      </span>
    }
    tooltip={translate('Loading')}
    onClick={() => {}}
    variant="text-secondary"
    disabled
    size={size}
  />
);

interface TableRefreshButtonProps {
  loading?: boolean;
  sorting?: Sorting & { loading?: boolean };
  fetch: (force?: boolean) => void;
  size?: ButtonSize;
}

export const TableRefreshButton: FunctionComponent<TableRefreshButtonProps> = (
  props,
) => {
  // Show spinner when:
  // 1. loading is true (general loading state)
  // 2. sorting.loading is true (sorting in progress)
  const showSpinner = props.loading || (props.sorting && props.sorting.loading);

  if (showSpinner) {
    return <LoadingSpinner size={props.size} />;
  }

  return (
    <BaseButton
      iconNode={<ArrowsClockwiseIcon weight="bold" />}
      tooltip={translate('Refresh')}
      onClick={() => props.fetch(true)}
      variant="text-secondary"
      size={props.size ?? 'lg'}
    />
  );
};
