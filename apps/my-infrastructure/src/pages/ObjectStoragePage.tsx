import { DatabaseIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { Project, Resource } from 'waldur-js-client';
import { ModelCard, Page, QueryState } from 'waldur-layout';
import { S3Browser } from 'waldur-s3-browser';
import { useCurrentUser } from 'waldur-shell';
import {
  BaseButton,
  Card,
  CardContent,
  NoResult,
  PropertyItem,
  PropertyList,
  ExternalTextLink,
} from 'waldur-ui';

import { ProjectPageHeader } from '../components';
import { portal } from '../links';
import { useMarketplaceResource, useObjectStorage } from '../queries';
import { ResourceStateBadge } from '../resourceState';
import { navigate, storageHref } from '../router';

const stateBadge = (resource: Pick<Resource, 'state'>) => (
  <ResourceStateBadge state={resource.state} />
);

/** One object storage resource: what it is, and the way to its buckets. */
const StorageCard = ({
  project,
  resource,
}: {
  project: Project;
  resource: Resource;
}) => (
  <ModelCard
    title={resource.name}
    subtitle={resource.offering_name}
    logo={resource.offering_thumbnail}
    body={
      <div className="text-sm">
        <PropertyList
          variant="summary"
          termWidth="sm"
          space={1.5}
          hideIfEmpty={false}
        >
          <PropertyItem
            label={translate('State')}
            value={stateBadge(resource)}
          />
          <PropertyItem
            label={translate('Provider')}
            value={resource.provider_name}
          />
          <PropertyItem label={translate('Plan')} value={resource.plan_name} />
        </PropertyList>
      </div>
    }
    footer={
      <BaseButton
        variant="text-primary"
        size="sm"
        label={translate('Buckets and files')}
        onClick={() => navigate(storageHref(project.uuid, resource.uuid))}
      />
    }
  />
);

/** The project's object storage, one card per storage resource. */
export const ObjectStoragePage = ({ project }: { project: Project }) => {
  const storage = useObjectStorage(project.uuid);
  return (
    <Page>
      <ProjectPageHeader
        project={project}
        title={translate('Object storage')}
        description={translate(
          'The object storage preordered for this project: its buckets and the files in them, reachable with any S3 client.',
        )}
      />
      <QueryState
        query={storage}
        errorTitle={translate('Could not load the object storage')}
        isEmpty={!storage.data?.length}
        empty={
          <Card>
            <CardContent>
              <NoResult
                icon={<DatabaseIcon weight="bold" size={24} />}
                title={translate('No object storage')}
                message={translate(
                  'This project does not have object storage preordered. Ask your service provider to add it.',
                )}
                noAction
              />
            </CardContent>
          </Card>
        }
      >
        {() => (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {storage.data.map((resource) => (
              <StorageCard
                key={resource.uuid}
                project={project}
                resource={resource}
              />
            ))}
          </div>
        )}
      </QueryState>
    </Page>
  );
};

/**
 * One object storage resource's buckets and files, browsed through one of
 * its API keys by waldur-s3-browser, as on the resource's page in the portal.
 */
export const StorageResourcePage = ({
  project,
  resourceUuid,
}: {
  project: Project;
  resourceUuid: string;
}) => {
  const resource = useMarketplaceResource(resourceUuid);
  const user = useCurrentUser();
  return (
    <Page>
      <ProjectPageHeader
        project={project}
        parent={{ section: 'storage', text: translate('Object storage') }}
        title={resource.data?.name ?? translate('Object storage')}
        badge={resource.data ? stateBadge(resource.data) : null}
        description={resource.data?.offering_name}
        actions={
          <ExternalTextLink href={portal.resource(resourceUuid)}>
            {translate('All details in the portal')}
          </ExternalTextLink>
        }
      />
      <QueryState
        query={resource}
        errorTitle={translate('Could not load the object storage')}
      >
        {() => (
          // The browser's bucket table is its own card.
          <S3Browser
            resource={resource.data}
            offering={{
              plugin_options: resource.data.offering_plugin_options,
            }}
            userUuid={user?.uuid}
            // This app has no API keys tab; the portal's resource page,
            // linked above, has.
            keysTabInPortal
          />
        )}
      </QueryState>
    </Page>
  );
};
