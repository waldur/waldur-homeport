import { FunctionComponent, ReactNode } from 'react';
import { Resource } from 'waldur-js-client';

import { CopyToClipboardButton } from '@/core/CopyToClipboardButton';
import { ResourceInfosystems } from '@/infosystem/ResourceInfosystems';

import {
  isStateShownAsPaused,
  ResourceStateField,
} from '../list/ResourceStateField';

import { ParentResourceLink } from './ParentResourceLink';
import { ResourceFlags } from './ResourceFlags';

interface ResourceDetailsHeaderTitleProps {
  resource: Resource;
  refreshButton?: ReactNode;
}

export const ResourceDetailsHeaderTitle: FunctionComponent<
  ResourceDetailsHeaderTitleProps
> = ({ resource, refreshButton }) => {
  return (
    <>
      <div className="flex flex-wrap gap-1.5 mb-0.5 sm:mb-1.5 items-center">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="mb-0 me-1.5 min-w-0 wrap-anywhere">{resource.name}</h3>
          <div className="flex shrink-0 items-center gap-1.5">
            <CopyToClipboardButton
              value={resource.name}
              className="hover:text-brand cursor-pointer"
              size={20}
            />
            <ResourceStateField
              resource={resource}
              shape="pill"
              tone="outline"
              hasBullet
              size="sm"
            />
            {refreshButton}
          </div>
        </div>

        <ResourceFlags
          resource={resource}
          hidePaused={isStateShownAsPaused(resource)}
        />
      </div>
      {/* Where the resource belongs: its parent and its infosystems. */}
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
        <ParentResourceLink resource={resource} />
        <ResourceInfosystems resourceUuid={resource.uuid} />
      </div>
    </>
  );
};
