import { PlusCircleIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { Project, Resource } from 'waldur-js-client';
import { ModelCard, Page } from 'waldur-layout';
import { useFormatMoney } from 'waldur-shell';
import {
  Badge,
  BaseButton,
  PropertyItem,
  PropertyList,
  StatCardGrid,
  StatCardBadge,
} from 'waldur-ui';

import { LimitRows, ProjectPageHeader } from '../components';
import { ServicesState } from '../PageStatus';
import { approverRolesText } from '../permissions';
import { useGrants } from '../queries';
import { RequestActions } from '../RequestActions';
import { navigate, sectionHref } from '../router';
import { headlineLimit, totalCost } from '../services';
import { InferenceService, useInferenceData } from '../useInferenceData';

const DASH = '—';

/** Where a requested service stands, from its order. */
const settingUpText = (resource: Resource, approvers?: string) => {
  const state = resource.order_in_progress?.state;
  if (state === 'pending-consumer') {
    return [
      translate('Awaiting approval'),
      approvers
        ? translate(
            '{approvers} approve it, here or in the portal; then the provider sets it up.',
            { approvers },
          )
        : translate(
            'Someone whose role may approve orders approves it; then the provider sets it up.',
          ),
    ] as const;
  }
  if (state === 'pending-provider') {
    return [
      translate('Waiting for the provider'),
      translate('{provider} accepts the request, then sets the service up.', {
        provider: resource.provider_name,
      }),
    ] as const;
  }
  return [
    translate('Being set up'),
    translate('Keys can be issued once it is active.'),
  ] as const;
};

/** The service's own state; a key's pause shows on the key, not here. */
const ServiceStateBadge = ({ resource }: { resource: Resource }) => {
  const [variant, label] =
    resource.state === 'Creating'
      ? (['info', settingUpText(resource)[0]] as const)
      : resource.paused
        ? (['warning', translate('Paused')] as const)
        : resource.state === 'Erred'
          ? (['danger', translate('Needs attention')] as const)
          : resource.state === 'Updating'
            ? (['info', translate('Changing')] as const)
            : (['success', translate('Active')] as const);
  return (
    <Badge variant={variant} shape="pill">
      {label}
    </Badge>
  );
};

const ServiceCard = ({
  service,
  project,
  userUuid,
  username,
  approvers,
}: {
  service: InferenceService;
  project: Project;
  userUuid?: string;
  username?: string;
  /** Who approves requests here, for the waiting card. */
  approvers?: string;
}) => {
  const { resource, endpoint, models } = service;
  const myKey = service.keys.find((key) => key.user_uuid === userUuid);
  const limit = headlineLimit(myKey?.spending_limit_status);
  const creating = resource.state === 'Creating';
  return (
    <ModelCard
      title={resource.offering_name}
      subtitle={resource.provider_name}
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
              value={<ServiceStateBadge resource={resource} />}
            />
            {creating ? (
              <PropertyItem
                label={translate('Next step')}
                value={settingUpText(resource, approvers)[1]}
              />
            ) : (
              <>
                <PropertyItem
                  label={translate('Endpoint · OpenAI-compatible')}
                  value={endpoint}
                  copyable={endpoint ?? undefined}
                  copyLabel={translate('Copy endpoint')}
                  copiedLabel={translate('Copied')}
                  ellipsis
                />
                <PropertyItem
                  label={translate('Models')}
                  value={
                    models
                      ? models.length
                      : translate('Models listed at the endpoint')
                  }
                />
                <PropertyItem
                  label={translate('Keys')}
                  value={service.keys.length}
                />
                {myKey && limit ? (
                  <LimitRows
                    statuses={[limit]}
                    prefix={translate('Your key')}
                  />
                ) : (
                  <PropertyItem
                    label={translate('Your key')}
                    value={
                      myKey
                        ? translate(
                            'Your key has no spending limit of its own.',
                          )
                        : translate(
                            'You have no key here yet. A project manager can issue you one.',
                          )
                    }
                  />
                )}
              </>
            )}
          </PropertyList>
        </div>
      }
      footer={
        creating ? (
          <RequestActions resource={resource} username={username} />
        ) : (
          <>
            <BaseButton
              variant="text-primary"
              size="sm"
              label={translate('Keys')}
              onClick={() => navigate(sectionHref(project.uuid, 'keys'))}
            />
            <BaseButton
              variant="text-primary"
              size="sm"
              label={translate('Models')}
              onClick={() => navigate(sectionHref(project.uuid, 'models'))}
            />
          </>
        )
      }
    />
  );
};

export const OverviewPage = ({ project }: { project: Project }) => {
  const data = useInferenceData(project);
  const grants = useGrants();
  const formatMoney = useFormatMoney();
  const paused = data.myKeys.filter((key) => key.state === 'Paused').length;
  const knownModels = data.services.reduce(
    (sum, service) => sum + (service.models?.length ?? 0),
    0,
  );

  return (
    <Page>
      <ProjectPageHeader
        project={project}
        title={project.name}
        description={translate(
          'The inference services of this project, and your keys for them.',
        )}
        actions={
          <BaseButton
            variant="primary"
            size="lg"
            iconNode={<PlusCircleIcon weight="bold" />}
            label={translate('Add a service')}
            onClick={() => navigate(sectionHref(project.uuid, 'add'))}
          />
        }
      />
      <ServicesState data={data} addHref={sectionHref(project.uuid, 'add')}>
        {() => (
          <>
            <StatCardGrid
              spaceless
              stats={[
                {
                  label: translate('Your spend this month'),
                  value: formatMoney(totalCost(data.myKeys)) ?? DASH,
                  footer: translate('Estimate, across your keys'),
                  link: {
                    to: sectionHref(project.uuid, 'usage'),
                    label: translate('Usage & limits'),
                  },
                },
                {
                  label: translate('Your keys'),
                  value: data.myKeys.length,
                  badge: paused ? (
                    <StatCardBadge variant="warning">
                      {translate('{count} paused', { count: paused })}
                    </StatCardBadge>
                  ) : undefined,
                  link: {
                    to: sectionHref(project.uuid, 'keys'),
                    label: translate('API keys'),
                  },
                },
                {
                  label: translate('Models'),
                  value: knownModels || DASH,
                  footer:
                    data.services.length === 1
                      ? translate('1 service')
                      : translate('{count} services', {
                          count: data.services.length,
                        }),
                  link: {
                    to: sectionHref(project.uuid, 'models'),
                    label: translate('Models'),
                  },
                },
              ]}
            />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
              {data.services.map((service) => (
                <ServiceCard
                  key={service.resource.uuid}
                  service={service}
                  project={project}
                  userUuid={data.me?.uuid}
                  username={data.me?.username}
                  approvers={approverRolesText(grants.data)}
                />
              ))}
            </div>
          </>
        )}
      </ServicesState>
    </Page>
  );
};
