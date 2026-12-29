import { CheckCircleIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { DASH_ESCAPE_CODE } from 'waldur-table';
import { Tooltip } from 'waldur-ui';

import { useRequestPresentation } from './requestPresentation';

interface PurchaseOrderCellProps {
  row: {
    purchase_order_required?: boolean;
    has_purchase_order?: boolean;
    purchase_order_reference?: string;
    attachment?: string | null;
  };
}

/**
 * Whether this request carries the purchase order its call entry demands.
 *
 * The missing state is a warning rather than a dash because it blocks
 * submission — validate_purchase_orders_present rejects the whole proposal.
 */
export const PurchaseOrderCell: FC<PurchaseOrderCellProps> = ({ row }) => {
  const { callVocabulary } = useRequestPresentation();
  if (!row.purchase_order_required && !row.has_purchase_order) {
    return <>{DASH_ESCAPE_CODE}</>;
  }
  if (!row.has_purchase_order) {
    return (
      <Tooltip
        label={
          callVocabulary
            ? translate(
                'This offering requires a purchase order. The proposal cannot be submitted until one is attached.',
              )
            : translate(
                'This offering requires a purchase order. The request cannot be submitted until one is attached.',
              )
        }
      >
        <span className="inline-flex items-center gap-1.5 text-warning">
          <WarningCircleIcon weight="bold" />
          {translate('Required')}
        </span>
      </Tooltip>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <CheckCircleIcon weight="bold" className="text-success" />
      {row.purchase_order_reference || translate('Attached')}
    </span>
  );
};
