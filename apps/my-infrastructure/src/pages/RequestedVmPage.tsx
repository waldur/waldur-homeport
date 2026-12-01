import { CheckIcon, HardDrivesIcon } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  marketplaceOrdersApproveByConsumer,
  marketplaceOrdersRejectByConsumer,
  OrderState,
  Project,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import {
  AlertItem,
  Badge,
  BaseButton,
  EmptyState,
  LoadingSpinner,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { nameList } from '../approval';
import { PageHeader, SectionCard } from '../components';
import { waitingForApprovalText } from '../createVmText';
import { formatGb, formatSize, formatWhen } from '../format';
import {
  QUERY_KEY,
  useApprovalRules,
  useCanApproveOrder,
  useCanSeeOrder,
  useMarketplaceResource,
  useMyRoles,
  useRequestedVmChoices,
  useTenants,
  isNotBuilt,
} from '../queries';
import { navigate, replace, sectionHref, vmHref } from '../router';
import { waitingFor } from '../vm';

/**
 * Whether the person who asked can still withdraw a VM request: only while it
 * waits for approval, and only if they can see the order. The backend has no
 * cancel for VM orders; the creator may reject their own order in that
 * state, but a role without ORDER.LIST cannot reach the order to do it.
 */
export const canWithdrawRequest = (
  state: OrderState | undefined,
  isRequester: boolean,
  canSeeOrder = true,
) => isRequester && canSeeOrder && state === 'pending-consumer';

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

const STEP_DOT: Record<StepState, string> = {
  done: 'bg-brand-solid text-white',
  current: 'border-2 border-warning bg-warning-subtle',
  next: 'border-2 border-secondary',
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
  const canApprove = useCanApproveOrder(resourceUuid);
  const rules = useApprovalRules(project);
  const order = resource.data?.order_in_progress;
  const canSeeOrder = useCanSeeOrder(order?.uuid);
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

  const invalidateQueries = [
    { queryKey: [QUERY_KEY] },
    { queryKey: ['table'] },
  ];
  const name = resource.data?.name ?? '';
  const backToList = () => navigate(sectionHref(project.uuid, 'vms'));

  const approve = useManagedMutation({
    mutationFn: () =>
      marketplaceOrdersApproveByConsumer({ path: { uuid: order.uuid } }),
    confirmation: {
      title: translate('Create {name}?', { name }),
      body: translate(
        'It is created on {quota} and billed from when it is running.',
        { quota: tenant?.name ?? resource.data?.parent_name ?? '' },
      ),
      options: {
        type: 'success',
        positiveButton: translate('Approve'),
        negativeButton: translate('Not now'),
      },
    },
    invalidateQueries,
    closeModal: false,
    successMessage: translate('{name} is approved and being set up.', {
      name,
    }),
    errorMessage: translate('Could not approve {name}.', { name }),
  });
  const decline = useManagedMutation<unknown, unknown, { input?: string }>({
    mutationFn: ({ input }) =>
      marketplaceOrdersRejectByConsumer({
        path: { uuid: order.uuid },
        body: { consumer_rejection_comment: input ?? '' },
      }),
    confirmation: {
      title: translate('Decline {name}?', { name }),
      body: translate('Whoever asked for it sees your reason.'),
      options: {
        type: 'danger',
        positiveButton: translate('Decline'),
        positiveButtonVariant: 'danger',
        negativeButton: translate('Not now'),
        showInput: true,
        inputLabel: translate('Reason'),
      },
    },
    invalidateQueries,
    closeModal: false,
    successMessage: translate('{name} is declined.', { name }),
    errorMessage: translate('Could not decline {name}.', { name }),
    onSuccess: backToList,
  });
  // The orders API cancels only Basic and Support orders. The person who
  // asked withdraws a VM request by rejecting it as consumer, which the
  // backend allows its creator while it waits for approval.
  const cancel = useManagedMutation({
    mutationFn: () =>
      marketplaceOrdersRejectByConsumer({
        path: { uuid: order.uuid },
        body: {
          consumer_rejection_comment: translate('Withdrawn by {name}.', {
            name: order.created_by_full_name || order.created_by_username,
          }),
        },
      }),
    confirmation: {
      title: translate('Cancel the request for {name}?', { name }),
      body: translate('Nothing has been created or billed for it.'),
      options: {
        type: 'warning',
        positiveButton: translate('Cancel request'),
        negativeButton: translate('Keep it'),
      },
    },
    invalidateQueries,
    closeModal: false,
    successMessage: translate('The request for {name} is cancelled.', {
      name,
    }),
    errorMessage: translate('Could not cancel the request for {name}.', {
      name,
    }),
    onSuccess: backToList,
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
      <div className="p-6">
        <EmptyState
          title={translate('This request is no longer waiting')}
          message={translate(
            'It was approved, declined or cancelled. The list of virtual machines shows where it is now.',
          )}
          action={
            <BaseButton
              variant="secondary"
              label={translate('All virtual machines')}
              onClick={backToList}
            />
          }
        />
      </div>
    );
  }

  const isManager = !!canApprove.data;
  const approvers = rules.data
    ? nameList(
        rules.data.approverNames,
        translate('or'),
        translate('and {count} more'),
      )
    : '';
  const isRequester =
    !!me.data && order.created_by_username === me.data.username;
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

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <PageHeader
        project={project}
        parent={{ section: 'vms', text: translate('Virtual machines') }}
        title={name}
        icon={<HardDrivesIcon size={24} weight="bold" />}
        badge={
          <Badge
            variant={settingUp ? 'info' : 'warning'}
            shape="pill"
            hasBullet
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
        actions={
          <>
            {isManager && atApproval ? (
              <>
                <BaseButton
                  variant="tertiary"
                  label={translate('Decline…')}
                  onClick={() => decline.mutate({})}
                  pending={decline.isPending}
                />
                <BaseButton
                  variant="primary"
                  label={translate('Approve')}
                  onClick={() => approve.mutate(undefined)}
                  pending={approve.isPending}
                />
              </>
            ) : null}
            {canWithdrawRequest(
              order.state,
              isRequester,
              !!canSeeOrder.data,
            ) ? (
              <BaseButton
                variant="tertiary"
                label={translate('Cancel request')}
                onClick={() => cancel.mutate(undefined)}
                pending={cancel.isPending}
              />
            ) : null}
          </>
        }
      />

      <AlertItem
        variant={settingUp ? 'info' : 'warning'}
        title={
          isManager && atApproval
            ? translate('{name} asked for this virtual machine', {
                name: order.created_by_full_name || order.created_by_username,
              })
            : waitingFor(order.state)
        }
        body={
          isManager && atApproval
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
                  isRequester,
                  atApproval,
                  canWithdraw: canWithdrawRequest(
                    order.state,
                    isRequester,
                    !!canSeeOrder.data,
                  ),
                })
        }
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <SectionCard title={translate('Progress')}>
          <ol className="flex flex-col">
            {requestSteps(order.state).map((step, index, steps) => (
              <li key={step.key} className="flex gap-3">
                <span className="flex flex-col items-center">
                  <span
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full ${STEP_DOT[step.state]}`}
                  >
                    {step.state === 'done' ? (
                      <CheckIcon size={14} weight="bold" aria-hidden="true" />
                    ) : null}
                  </span>
                  {index < steps.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className={`min-h-5 w-0 flex-1 border-l-2 ${step.state === 'done' ? 'border-brand' : 'border-secondary'}`}
                    />
                  ) : null}
                </span>
                <span className="flex flex-col pb-4">
                  <span
                    className={
                      step.state === 'next'
                        ? 'font-medium text-tertiary'
                        : 'font-semibold'
                    }
                  >
                    {step.title}
                  </span>
                  {step.key === 'requested' ? (
                    <span className="text-xs text-tertiary">
                      {[
                        formatWhen(order.created),
                        order.created_by_full_name
                          ? translate('by {name}', {
                              name: order.created_by_full_name,
                            })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    </span>
                  ) : step.key === 'approval' &&
                    step.state === 'done' &&
                    order.consumer_reviewed_by_full_name ? (
                    <span className="text-xs text-tertiary">
                      {translate('by {name}', {
                        name: order.consumer_reviewed_by_full_name,
                      })}
                    </span>
                  ) : step.state === 'current' ? (
                    <span className="text-xs text-warning">
                      {step.key === 'setup'
                        ? translate('In progress')
                        : step.key === 'approval' && approvers
                          ? translate('Waiting for {names}', {
                              names: approvers,
                            })
                          : translate('Waiting')}
                    </span>
                  ) : null}
                  <span className="sr-only">
                    {step.state === 'done'
                      ? translate('Done')
                      : step.state === 'current'
                        ? translate('Current step')
                        : translate('Not started')}
                  </span>
                </span>
              </li>
            ))}
          </ol>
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
    </div>
  );
};
