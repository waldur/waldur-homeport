import { FC, useMemo } from 'react';
import {
  OpenStackDnsZone,
  openstackDnsZonesShare,
  openstackTenantsList,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import { createLoadOptions } from '@/form/select';
import { translate } from '@/i18n';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ResourceActionDialog } from '@/resource/actions/ResourceActionDialog';
import { ActionDialogProps } from '@/resource/actions/types';

export const ShareDnsZoneDialog: FC<ActionDialogProps<OpenStackDnsZone>> = ({
  resolve: { resource, refetch },
}) => {
  const mutation = useManagedMutation<
    any,
    any,
    { target_tenant: { uuid: string } }
  >({
    mutationFn: (formData) =>
      openstackDnsZonesShare({
        path: { uuid: resource.uuid },
        body: { target_tenant: formData.target_tenant.uuid },
      }),
    successMessage: translate('Sharing of the zone has been scheduled.'),
    errorMessage: translate('Unable to share the zone.'),
    refetch,
  });

  // Tenants of the zone's own cloud, less the zone's own tenant and those it
  // is already shared with: the backend refuses both.
  const tenantLoader = useMemo(() => {
    const excluded = new Set([
      resource.tenant_uuid,
      ...(resource.shares ?? []).map((share) => share.target_tenant_uuid),
    ]);
    const load = createLoadOptions(openstackTenantsList, 'name', {
      service_settings_uuid: resource.service_settings_uuid,
      field: ['uuid', 'name', 'url'],
    });
    return async (...args: Parameters<typeof load>) => {
      const result = await load(...args);
      return {
        ...result,
        options: result.options.filter((tenant) => !excluded.has(tenant.uuid)),
      };
    };
  }, [resource.service_settings_uuid, resource.tenant_uuid, resource.shares]);

  return (
    <ResourceActionDialog
      dialogTitle={translate('Share DNS zone')}
      dialogSubtitle={
        <ScopeSubtitle label={translate('Zone')} name={resource.name} />
      }
      dialogFullButtons
      dialogSubmitLabel={translate('Share')}
      formFields={[
        {
          name: 'target_tenant',
          label: translate('Tenant'),
          type: 'async_select',
          required: true,
          validate: required,
          loadOptions: tenantLoader,
          getOptionLabel: (option) => option.name,
          getOptionValue: (option) => option.uuid,
          help_text: translate(
            'The tenant may then add records of its own to the zone. Only this tenant can change or delete the zone.',
          ),
        },
      ]}
      submitForm={mutation.mutateAsync}
    />
  );
};
