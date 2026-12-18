import { PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { ProviderOfferingDetails } from 'waldur-js-client';

import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { formatLocalePercent } from '@/core/formatNumber';
import { lazyComponent } from '@/core/lazyComponent';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { propVal } from '@/property/propertyFields';
import { useUser } from '@/workspace/hooks';

import { deleteOfferingPromise, getOfferingPromise } from './api';
import { getSourceLabel } from './labels';

const OfferingPromiseDialog = lazyComponent(() =>
  import('./OfferingPromiseDialog').then((module) => ({
    default: module.OfferingPromiseDialog,
  })),
);

const OFFERING_PROMISE_QUERY_KEY = 'InfosystemOfferingPromise';

/**
 * The availability the offering promises, which the infosystems using it
 * calculate their own from. Staff and the provider set it.
 */
export const OfferingPromiseSection: FC<{
  offering: ProviderOfferingDetails;
}> = ({ offering }) => {
  const user = useUser();
  const { openDialog } = useModal();
  const canManage = hasPermission(user, {
    permission: PermissionEnum.UPDATE_OFFERING,
    customerId: offering.customer_uuid,
  });
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [OFFERING_PROMISE_QUERY_KEY, offering.uuid],
    queryFn: () => getOfferingPromise(offering.uuid),
  });

  const remove = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => deleteOfferingPromise(data.uuid),
    successMessage: translate('The availability promise has been removed.'),
    errorMessage: translate('Unable to remove the availability promise.'),
    refetch: () => {
      refetch();
    },
    closeModal: false,
    confirmation: {
      title: translate('Remove the availability promise'),
      body: translate(
        'Infosystems using this offering will count its availability as unknown.',
      ),
      options: { forDeletion: true },
    },
  });

  const edit = () =>
    openDialog(OfferingPromiseDialog, {
      resolve: { offering, promise: data, refetch: () => refetch() },
    });

  return (
    <Card bordered data-testid="offering-promise-section">
      <CardHeader>
        <CardTitle as="div" className="h5">
          {translate('Availability promise')}
        </CardTitle>
        {canManage && !isLoading && !isError && (
          <CardToolbar>
            {data ? (
              <>
                <BaseButton
                  variant="secondary"
                  size="sm"
                  iconNode={<PencilSimpleIcon weight="bold" />}
                  label={translate('Edit')}
                  onClick={edit}
                />
                <BaseButton
                  variant="danger"
                  size="sm"
                  iconNode={<TrashIcon weight="bold" />}
                  label={translate('Remove')}
                  onClick={() => remove.mutate()}
                  pending={remove.isPending}
                />
              </>
            ) : (
              <BaseButton
                variant="primary"
                size="sm"
                iconNode={<PlusIcon weight="bold" />}
                label={translate('Set promise')}
                onClick={edit}
              />
            )}
          </CardToolbar>
        )}
      </CardHeader>
      <CardContent>
        <p className="mb-3 text-sm text-tertiary">
          {translate(
            'The share of time resources of this offering are up. Infosystems using it calculate their availability from it; an offering defining a site gives that site its figure.',
          )}
        </p>
        {isLoading ? (
          <LoadingSpinner />
        ) : isError ? (
          <LoadingErred loadData={refetch} />
        ) : data ? (
          <PropertyList variant="summary">
            <PropertyItem
              label={translate('Availability')}
              value={formatLocalePercent(Number(data.availability) / 100, {
                maximumFractionDigits: 3,
              })}
            />
            <PropertyItem
              label={translate('Source')}
              value={getSourceLabel(data.source)}
            />
            <PropertyItem label={translate('Note')} value={data.note} />
            <PropertyItem
              label={translate('Last changed')}
              value={propVal.date(data.modified)}
            />
            <PropertyItem
              label={translate('Changed by')}
              value={data.modified_by_name}
            />
          </PropertyList>
        ) : (
          <p className="mb-0 text-secondary">
            {translate('This offering promises no availability yet.')}
          </p>
        )}
      </CardContent>
    </Card>
  );
};
