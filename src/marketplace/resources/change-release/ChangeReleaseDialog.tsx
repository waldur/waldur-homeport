import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Field, Form, useFormState } from 'react-final-form';
import {
  marketplaceResourcesReleaseTargetsRetrieve,
  marketplaceResourcesSwitchRelease,
  ResourceReleaseTarget,
  ResourceReleaseTargets,
} from 'waldur-js-client';

import { AlertItem, Badge, SingleProperty } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { FormFooter } from '@/form';
import { ChoicesTable } from '@/form/ChoicesTable';
import { translate } from '@/i18n';
import { ReleaseStabilityBadge } from '@/marketplace/releases/ReleaseBadges';
import { ReleaseChangelog } from '@/marketplace/releases/ReleaseChangelog';
import { getReleaseLabel } from '@/marketplace/releases/utils';
import { ModalDialog } from '@/modal/ModalDialog';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PermissionEnum } from '@/permissions/enums';
import { hasConsumerPermission } from '@/permissions/hasPermission';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import { useUser } from '@/workspace/hooks';

import { getMarketplaceResourceUuid } from '../actions/utils';

import { getReleaseTargetsQueryKey } from './queryKeys';

interface ChangeReleaseDialogProps {
  resolve: {
    resource: {
      uuid: string;
      name: string;
      marketplace_resource_uuid?: string;
      offering_type?: string;
      project_uuid?: string;
      customer_uuid?: string;
    };
    refetch?(): void;
  };
}

interface FormValues {
  target?: { uuid: string; version: string };
}

/** What the selected target brings: each release passed, oldest first. */
const SelectedTargetChangelog = ({
  targets,
}: {
  targets: ResourceReleaseTarget[];
}) => {
  const { values } = useFormState<FormValues>();
  const target = targets.find(({ uuid }) => uuid === values.target?.uuid);
  if (!target) {
    return null;
  }
  // A downgrade passes no release; show what the target itself holds.
  const changelogs = target.included_releases.length
    ? target.included_releases
    : [target];
  return (
    <div className="mt-4">
      <strong>
        {target.is_upgrade
          ? translate('What changes')
          : translate('Release notes of {version}', {
              version: target.version,
            })}
      </strong>
      <div className="flex flex-col gap-4 mt-2 max-h-80 overflow-y-auto">
        {changelogs.map((release) => (
          <ReleaseChangelog
            key={release.version}
            version={release.version}
            releasedAt={release.released_at}
            changelog={release.changelog}
          />
        ))}
      </div>
    </div>
  );
};

const ChangeReleaseForm = ({
  resource,
  data,
  refetch,
}: {
  resource: ChangeReleaseDialogProps['resolve']['resource'];
  data: ResourceReleaseTargets;
  refetch?(): void;
}) => {
  const user = useUser();
  const label = getReleaseLabel({ release_label: data.settings.label });
  const resourceUuid = getMarketplaceResourceUuid(resource);

  const orderCanBeApproved = hasConsumerPermission(user, {
    permission: PermissionEnum.APPROVE_ORDER,
    customerId: resource.customer_uuid,
    projectId: resource.project_uuid,
  });

  const mutation = useManagedMutation<any, any, FormValues>({
    mutationFn: (values) =>
      marketplaceResourcesSwitchRelease({
        path: { uuid: resourceUuid },
        body: { release_version: values.target.version },
      }),
    successMessage: translate('{label} change request has been submitted.', {
      label,
    }),
    errorMessage: translate('Unable to submit {label} change request.', {
      label,
    }),
    refetch,
    // The action reads the same targets to say why it is disabled.
    invalidateQueries: [{ queryKey: getReleaseTargetsQueryKey(resourceUuid) }],
  });

  const choices = useMemo(
    () =>
      data.targets.map((target) => ({
        uuid: target.uuid,
        url: target.version,
        name: target.version,
        version: target.version,
        stability: <ReleaseStabilityBadge stability={target.stability} />,
        released: target.released_at
          ? formatDate(target.released_at)
          : DASH_ESCAPE_CODE,
        direction: target.is_upgrade ? (
          <Badge variant="success" size="sm" shape="pill">
            {translate('Upgrade')}
          </Badge>
        ) : (
          <Badge variant="warning" size="sm" shape="pill">
            {translate('Downgrade')}
          </Badge>
        ),
      })),
    [data.targets],
  );
  const columns = useMemo(
    () => [
      { name: 'version', label: translate('Version') },
      { name: 'stability', label: translate('Stability') },
      { name: 'released', label: translate('Released') },
      { name: 'direction', label: translate('Change') },
    ],
    [],
  );

  const pending = Boolean(data.pending_version);
  const title = translate('Change {label}', { label });

  return (
    <Form<FormValues>
      onSubmit={(values) =>
        mutation.mutateAsync(values).catch(() => {
          /* error handled by useManagedMutation */
        })
      }
      render={({ handleSubmit, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={title}
            subtitle={
              <ScopeSubtitle
                label={translate('Resource name')}
                name={resource.name}
              />
            }
            footer={
              <FormFooter
                submitLabel={
                  orderCanBeApproved
                    ? translate('Submit')
                    : translate('Request for a change')
                }
                submitDisabled={pending || !values.target}
                submitDisabledReason={
                  pending
                    ? translate(
                        'A change of {label} is already waiting to be completed.',
                        { label },
                      )
                    : translate('Select the {label} to move to.', { label })
                }
              />
            }
          >
            <SingleProperty
              label={translate('Current {label}', { label })}
              value={data.current_version || translate('Not set')}
              className="mb-4"
            />
            {pending ? (
              <AlertItem
                type="floating"
                variant="warning"
                className="mb-4"
                title={translate(
                  'A change to {version} is waiting to be completed.',
                  { version: data.pending_version },
                )}
                body={translate(
                  'Another change can be requested once that order is done.',
                )}
              />
            ) : null}
            {data.targets.length ? (
              <>
                <strong>{translate('New {label}', { label })}</strong>
                <Field
                  name="target"
                  render={(fieldProps) => (
                    <ChoicesTable
                      columns={columns}
                      choices={choices}
                      input={fieldProps.input}
                    />
                  )}
                />
                <SelectedTargetChangelog targets={data.targets} />
              </>
            ) : pending ? null : (
              <p className="mb-0">
                {data.change_refusal ||
                  translate('There is no other {label} to move to.', {
                    label,
                  })}
              </p>
            )}
          </ModalDialog>
        </form>
      )}
    />
  );
};

export const ChangeReleaseDialog: FC<ChangeReleaseDialogProps> = ({
  resolve: { resource, refetch },
}) => {
  const resourceUuid = getMarketplaceResourceUuid(resource);
  const query = useQuery({
    queryKey: getReleaseTargetsQueryKey(resourceUuid),
    queryFn: () =>
      marketplaceResourcesReleaseTargetsRetrieve({
        path: { uuid: resourceUuid },
      }).then((response) => response.data),
    refetchOnWindowFocus: false,
  });
  if (query.data) {
    return (
      <ChangeReleaseForm
        resource={resource}
        data={query.data}
        refetch={refetch}
      />
    );
  }
  return (
    <ModalDialog title={translate('Change release')}>
      {query.isLoading ? (
        <LoadingSpinner />
      ) : (
        <h3>{translate('Unable to load data.')}</h3>
      )}
    </ModalDialog>
  );
};
