import { FunctionComponent } from 'react';
import { RequestedOffering } from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import { ExpandableContainer } from '@/table/ExpandableContainer';

import { CallOfferingComponentRules } from './CallOfferingComponentRules';
import { CallOfferingContactField } from './CallOfferingContactField';
import { CallOfferingOptionalToAcceptField } from './CallOfferingOptionalToAcceptField';
import { CallOfferingRequestChecklistField } from './CallOfferingRequestChecklistField';
import { CallOfferingRoundsField } from './CallOfferingRoundsField';
import { CallOfferingSingleRequestField } from './CallOfferingSingleRequestField';

interface CallOfferingExpandableRowProps {
  row: RequestedOffering;
  call: Call;
  refetch(): void;
  readOnlyReason?: string;
}

export const CallOfferingExpandableRow: FunctionComponent<
  CallOfferingExpandableRowProps
> = ({ row, call, refetch, readOnlyReason }) => (
  <ExpandableContainer>
    <PropertyList>
      <PropertyItem label={translate('Plan')} value={row.plan_details?.name} />
      <CallOfferingRoundsField
        offering={row}
        call={call}
        refetch={refetch}
        readOnlyReason={readOnlyReason}
      />
      <CallOfferingRequestChecklistField
        offering={row}
        call={call}
        refetch={refetch}
        readOnlyReason={readOnlyReason}
      />
      <CallOfferingContactField
        offering={row}
        call={call}
        refetch={refetch}
        readOnlyReason={readOnlyReason}
      />
      <CallOfferingSingleRequestField
        offering={row}
        call={call}
        refetch={refetch}
        readOnlyReason={readOnlyReason}
      />
      <CallOfferingOptionalToAcceptField
        offering={row}
        call={call}
        refetch={refetch}
        readOnlyReason={readOnlyReason}
      />
    </PropertyList>
    <div className="mt-3">
      <CallOfferingComponentRules
        offering={row}
        call={call}
        refetch={refetch}
        readOnlyReason={readOnlyReason}
      />
    </div>
  </ExpandableContainer>
);
