import { FunctionComponent } from 'react';
import { RequestedOffering } from 'waldur-js-client';

import { SingleProperty } from 'waldur-ui';

import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import { ExpandableContainer } from '@/table/ExpandableContainer';

import { CallOfferingComponentRules } from './CallOfferingComponentRules';
import { CallOfferingOptionalToAcceptField } from './CallOfferingOptionalToAcceptField';
import { CallOfferingRequestChecklistField } from './CallOfferingRequestChecklistField';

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
    <SingleProperty
      label={translate('Plan')}
      value={row.plan_details?.name}
      hideIfEmpty={false}
    />
    <div className="mt-3">
      <CallOfferingRequestChecklistField
        offering={row}
        call={call}
        refetch={refetch}
        readOnlyReason={readOnlyReason}
      />
    </div>
    <div className="mt-3">
      <CallOfferingOptionalToAcceptField
        offering={row}
        call={call}
        refetch={refetch}
        readOnlyReason={readOnlyReason}
      />
    </div>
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
