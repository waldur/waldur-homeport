import { FunctionComponent } from 'react';
import { Resource } from 'waldur-js-client';

import { CopyToClipboardButton } from '@/core/CopyToClipboardButton';
import { PublicMaintenanceBadge } from '@/maintenance/public/PublicMaintenanceBadge';

import { ResourceFlags } from '../details/ResourceFlags';

import { PublicResourceLink } from './PublicResourceLink';
import { isStateShownAsPaused } from './ResourceStateField';

interface ResourceNameFieldProps {
  row: Resource;
  providerUuid?: string;
  /** Set in lists with a State column, which shows a paused resource as such. */
  hasStateColumn?: boolean;
}

export const ResourceNameField: FunctionComponent<ResourceNameFieldProps> = ({
  row,
  providerUuid,
  hasStateColumn,
}) => {
  return (
    <div className="flex items-center gap-1 flex-wrap">
      <PublicResourceLink row={row} providerUuid={providerUuid} />
      <CopyToClipboardButton
        value={row.name}
        className="hover:text-brand cursor-pointer inline-block"
      />
      <ResourceFlags
        resource={row}
        hidePaused={hasStateColumn && isStateShownAsPaused(row)}
      />
      <PublicMaintenanceBadge offeringUuid={row.offering_uuid} compact />
    </div>
  );
};
