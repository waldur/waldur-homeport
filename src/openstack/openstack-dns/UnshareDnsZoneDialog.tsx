import { FC, useMemo } from 'react';
import { OpenStackDnsZone, openstackDnsZonesUnshare } from 'waldur-js-client';

import { required } from '@/core/validators';
import { translate } from '@/i18n';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ResourceActionDialog } from '@/resource/actions/ResourceActionDialog';
import { ActionDialogProps } from '@/resource/actions/types';

export const UnshareDnsZoneDialog: FC<ActionDialogProps<OpenStackDnsZone>> = ({
  resolve: { resource, refetch },
}) => {
  const mutation = useManagedMutation<any, any, { share: string }>({
    mutationFn: (formData) =>
      openstackDnsZonesUnshare({
        path: { uuid: resource.uuid },
        body: { share: formData.share },
      }),
    successMessage: translate('Unsharing of the zone has been scheduled.'),
    errorMessage: translate('Unable to unshare the zone.'),
    refetch,
  });

  // Every share, also one with a project Waldur does not know: that one is
  // named by its project ID.
  const options = useMemo(
    () =>
      (resource.shares || []).map((share) => ({
        value: share.uuid,
        label:
          share.target_tenant_name ||
          translate('Project {id}', { id: share.target_project_id }),
      })),
    [resource.shares],
  );

  return (
    <ResourceActionDialog
      dialogTitle={translate('Unshare DNS zone')}
      dialogSubtitle={
        <ScopeSubtitle label={translate('Zone')} name={resource.name} />
      }
      dialogFullButtons
      dialogSubmitLabel={translate('Unshare')}
      formFields={[
        {
          name: 'share',
          label: translate('Shared with'),
          type: 'select',
          options,
          required: true,
          validate: required,
          help_text: translate(
            'Designate refuses while the project still has records in the zone.',
          ),
        },
      ]}
      submitForm={mutation.mutateAsync}
    />
  );
};
