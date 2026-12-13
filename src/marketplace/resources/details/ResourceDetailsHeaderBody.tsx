import { useQuery } from '@tanstack/react-query';
import { FunctionComponent, ReactNode } from 'react';
import {
  PublicOfferingDetails,
  Resource,
  marketplaceOfferingUsersList,
  projectsRetrieve,
} from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { STALE_TIME } from '@/core/constants';
import { translate } from '@/i18n';
import {
  canSeeProjectBilling,
  PROJECT_BILLING_FIELDS,
} from '@/permissions/projectBillingVisibility';
import { useUser } from '@/workspace/hooks';

import { BackendIdField } from './BackendIdField';
import { EndDateField } from './EndDateField';
import { OfferingDetailsField } from './OfferingDetailsField';
import { OfferingUserDetailsField } from './OfferingUserDetailsField';
import { ReleaseVersionField } from './ReleaseVersionField';

interface ResourceDetailsHeaderBodyProps {
  resource: Resource;
  offering: PublicOfferingDetails;
  /**
   * The project and the viewer's own offering user are consumer data a
   * provider-side user cannot read, so they are not requested.
   */
  providerView?: boolean;
  team?: ReactNode;
}

export const ResourceDetailsHeaderBody: FunctionComponent<
  ResourceDetailsHeaderBodyProps
> = ({ resource, offering, providerView = false, team }) => {
  const user = useUser();

  const { data: project } = useQuery({
    queryKey: ['display-project-billing', resource.project_uuid],
    queryFn: () =>
      resource.project_uuid
        ? projectsRetrieve({
            path: { uuid: resource.project_uuid },
            query: { field: [...PROJECT_BILLING_FIELDS] },
          }).then((response) => response.data)
        : null,
    enabled: !providerView,
    refetchOnWindowFocus: false,
    staleTime: STALE_TIME,
  });
  const { data: offeringUser } = useQuery({
    queryKey: ['fetchOfferingUser', user?.uuid, offering?.uuid],
    queryFn: () =>
      user?.uuid && offering?.uuid
        ? marketplaceOfferingUsersList({
            query: {
              user_uuid: user.uuid,
              offering_uuid: [offering.uuid],
              field: ['uuid', 'username', 'state', 'service_provider_comment'],
            },
          }).then((response) => response.data[0] || null)
        : null,
    enabled: !providerView && !!(user?.uuid && offering?.uuid),
    staleTime: STALE_TIME,
  });

  return (
    <>
      {resource.description ? <p>{resource.description}</p> : null}
      {/* One list, so the rows share a term column: a quarter of the header,
          as Field's 3/9 split was. A lone row took the default 200px and
          wrapped the offering name. */}
      <PropertyList variant="summary" termWidth="25%">
        <OfferingDetailsField
          offering={offering}
          concealBillingInfo={!!project && !canSeeProjectBilling(user, project)}
        />
        <ReleaseVersionField resource={resource} />
        <BackendIdField resource={resource} offering={offering} />
        <EndDateField resource={resource} />
        <OfferingUserDetailsField
          offeringUser={offeringUser}
          resource={resource}
        />
        {team && <PropertyItem label={translate('Team')} value={team} />}
      </PropertyList>
    </>
  );
};
