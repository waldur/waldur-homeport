import { ClockCounterClockwiseIcon } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { OrderState, Project } from 'waldur-js-client';
import { Page, SectionCard } from 'waldur-layout';
import { OrderRequestButtons, useOrderRequest } from 'waldur-marketplace';
import {
  AlertItem,
  Badge,
  BaseButton,
  LoadingSpinner,
  NoResult,
  PropertyItem,
  PropertyList,
  VerticalProgressSteps,
} from 'waldur-ui';

import { nameList } from '../approval';
import { ProjectPageHeader } from '../components';
import { waitingForApprovalText } from '../createVmText';
import { formatGb, formatSize, formatWhen } from '../format';
import {
  QUERY_KEY,
  useApprovalRules,
  useMarketplaceResource,
  useMyRoles,
  useRequestedVmChoices,
  useTenants,
  isNotBuilt,
} from '../queries';
import { navigate, replace, sectionHref, vmHref } from '../router';
import { waitingFor } from '../vm';

type StepState = 'done' | 'current' | 'next';

/** The steps from asking to logging in, and where this request is. */
export const requestSteps = (
  state?: OrderState,
): { key: string; title: string; state: StepState }[] => {
  const atApproval =
    state === 'pending-consumer' || state === 'pending-project';
  const atProvider = state === 'pending-provider';
  const atSchedule = state === 'pending-start-date';
  const settingUp = state === 'executing';
  return [
    { key: 'requested', title: translate('Requested'), state: 'done' },
    {
      key: 'approval',
      title: translate('Approval'),
      state: atApproval ? 'current' : 'done',
    },
    ...(atProvider
      ? [
          {
            key: 'provider',
            title: translate('Accepted by the service provider'),
            state: 'current' as StepState,
          },
        ]
      : []),
    ...(atSchedule
      ? [
          {
            key: 'schedule',
            title: translate('Waiting for its start date'),
            state: 'current' as StepState,
          },
        ]
      : []),
    {
      key: 'setup',
      title: translate('Being set up'),
      state: settingUp ? 'current' : 'next',
    },
    { key: 'ready', title: translate('Ready to connect'), state: 'next' },
  ];
};

export const RequestedVmPage = ({
  project,
  resourceUuid,
}: {
  project: Project;
  resourceUuid: string;
}) => {
  const resource = useMarketplaceResource(resourceUuid, true);
  const me = useMyRoles();
  const rules = useApprovalRules(project);
  const order = resource.data?.order_in_progress;
  const waiting = !!resource.data && isNotBuilt(resource.data);
  const settingUp = order?.state === 'executing';
  const choices = useRequestedVmChoices(
    waiting ? resource.data?.attributes : undefined,
  );
  const tenants = useTenants(project.uuid);
  const tenant = tenants.data?.find(
    (item) => item.uuid === resource.data?.parent_uuid,
  );

  // Once the VM exists, this page has nothing more to say: show the VM.
  const instanceUuid =
    resource.data && !waiting && resource.data.state !== 'Terminated'
      ? (resource.data.resource_uuid ?? undefined)
      : undefined;
  useEffect(() => {
    if (instanceUuid) {
      replace(vmHref(project.uuid, instanceUuid));
    }
  }, [instanceUuid, project.uuid]);

  const name = resource.data?.name ?? '';
  const backToList = () => navigate(sectionHref(project.uuid, 'vms'));

  const request = useOrderRequest({
    resourceUuid,
    order,
    name,
    username: me.data?.username,
    queryKey: [QUERY_KEY],
    texts: {
      approveTitle: translate('Create {name}?', { name }),
      approveBody: translate(
        'It is created on {quota} and billed from when it is running.',
        { quota: tenant?.name ?? resource.data?.parent_name ?? '' },
      ),
      approved: translate('{name} is approved and being set up.', { name }),
      withdrawBody: translate('Nothing has been created or billed for it.'),
    },
    invalidateQueries: [{ queryKey: [QUERY_KEY] }, { queryKey: ['table'] }],
    onClosed: backToList,
  });

  if (resource.isLoading || instanceUuid) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <LoadingSpinner />
      </div>
    );
  }
  if (
    !resource.data ||
    resource.data.project_uuid !== project.uuid ||
    !waiting ||
    !order
  ) {
    return (
      <Page>
        <NoResult
          icon={<ClockCounterClockwiseIcon weight="bold" size={24} />}
          title={translate('This request is no longer waiting')}
          message={translate(
            'It was approved, declined or withdrawn. The list of virtual machines shows where it is now.',
          )}
          actions={
            <BaseButton
              variant="tertiary"
              label={translate('All virtual machines')}
              size="lg"
              onClick={backToList}
            />
          }
        />
      </Page>
    );
  }

  const approvers = rules.data
    ? nameList(
        rules.data.approverNames,
        translate('or'),
        translate('and {count} more'),
      )
    : '';
  const atApproval =
    order.state === 'pending-consumer' || order.state === 'pending-project';
  const { flavor, image, subnet, key } = choices.data ?? {};
  const quotaName = tenant?.name ?? resource.data.parent_name;
  const usage = (tenant?.current_usages ?? {}) as Record<string, number>;
  const limits = (tenant?.limits ?? {}) as Record<string, number>;
  const requestedKey = (resource.data.attributes as Record<string, unknown>)
    ?.ssh_public_key;
  const systemDisk = Number(
    (resource.data.attributes as Record<string, unknown>)?.system_volume_size,
  );

  /** Under a step: when and by whom, or who it waits for. */
  const stepNote = (step: { key: string; state: StepState }) => {
    if (step.key === 'requested') {
      return [
        formatWhen(order.created),
        order.created_by_full_name
          ? translate('by {name}', { name: order.created_by_full_name })
          : null,
      ]
        .filter(Boolean)
        .join(' ');
    }
    if (
      step.key === 'approval' &&
      step.state === 'done' &&
      order.consumer_reviewed_by_full_name
    ) {
      return translate('by {name}', {
        name: order.consumer_reviewed_by_full_name,
      });
    }
    if (step.state === 'current') {
      return step.key === 'setup'
        ? translate('In progress')
        : step.key === 'approval' && approvers
          ? translate('Waiting for {names}', { names: approvers })
          : translate('Waiting');
    }
    return undefined;
  };

  return (
    <Page>
      <ProjectPageHeader
        project={project}
        parent={{ section: 'vms', text: translate('Virtual machines') }}
        title={name}
        badge={
          <Badge
            variant={settingUp ? 'info' : 'warning'}
            shape="pill"
            className="shrink-0 whitespace-nowrap"
          >
            {waitingFor(order.state)}
          </Badge>
        }
        description={[
          translate('Requested'),
          image?.name,
          flavor ? formatSize(flavor.cores, flavor.ram) : null,
          quotaName
            ? translate('on compute quota {name}', { name: quotaName })
            : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={<OrderRequestButtons request={request} look="page" />}
      />

      <AlertItem
        type="floating"
        variant={settingUp ? 'info' : 'warning'}
        title={
          request.canApprove
            ? translate('{name} asked for this virtual machine', {
                name: order.created_by_full_name || order.created_by_username,
              })
            : waitingFor(order.state)
        }
        body={
          request.canApprove
            ? translate(
                'Approving it creates the VM on {quota}, which it is billed as part of: it has no charge of its own.',
                { quota: quotaName ?? '' },
              )
            : settingUp
              ? order.consumer_reviewed_by_full_name
                ? translate(
                    'Approved by {name}. It usually takes a few minutes; this page moves on to the VM when it is there.',
                    { name: order.consumer_reviewed_by_full_name },
                  )
                : translate(
                    'It usually takes a few minutes; this page moves on to the VM when it is there.',
                  )
              : waitingForApprovalText({
                  approvers,
                  isRequester: request.isRequester,
                  atApproval,
                  canWithdraw: request.canWithdraw,
                })
        }
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <SectionCard title={translate('Progress')}>
          <VerticalProgressSteps
            steps={requestSteps(order.state).map((step) => ({
              key: step.key,
              label: step.title,
              completed: step.state === 'done',
              // Waiting on someone reads amber, as the request's badge.
              variant:
                step.state === 'current' && step.key !== 'setup'
                  ? 'warning'
                  : undefined,
              description: stepNote(step),
            }))}
          />
        </SectionCard>

        <SectionCard title={translate('What was requested')}>
          {choices.isLoading ? (
            <LoadingSpinner />
          ) : (
            <PropertyList variant="summary">
              <PropertyItem
                label={translate('Size')}
                value={
                  flavor
                    ? `${flavor.name} · ${formatSize(flavor.cores, flavor.ram)}`
                    : undefined
                }
              />
              <PropertyItem
                label={translate('System disk')}
                value={systemDisk ? formatGb(systemDisk) : undefined}
              />
              <PropertyItem
                label={translate('Operating system')}
                value={image?.name}
              />
              <PropertyItem
                label={translate('Compute quota')}
                value={
                  quotaName && flavor && limits.cores != null
                    ? translate(
                        '{quota} · {used} of {limit} vCPU in use, {after} after this',
                        {
                          quota: quotaName,
                          used: usage.cores ?? 0,
                          limit: limits.cores,
                          after: (usage.cores ?? 0) + flavor.cores,
                        },
                      )
                    : quotaName
                }
              />
              <PropertyItem
                label={translate('Network')}
                value={
                  subnet
                    ? [subnet.name, subnet.cidr].filter(Boolean).join(' · ')
                    : undefined
                }
              />
              <PropertyItem
                label={translate('SSH key')}
                value={
                  key?.name ??
                  // Someone else's key cannot be read: say whose it is.
                  (requestedKey
                    ? translate('{name}\u2019s key', {
                        name:
                          order.created_by_full_name ||
                          order.created_by_username,
                      })
                    : undefined)
                }
                placeholder={translate('None')}
              />
            </PropertyList>
          )}
        </SectionCard>
      </div>
    </Page>
  );
};
