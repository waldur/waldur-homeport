import { FC } from 'react';
import {
  type OpenStackDnsZoneRequest,
  openstackTenantsCreateDnsZone,
} from 'waldur-js-client';

import { email, required } from '@/core/validators';
import { translate } from '@/i18n';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { OpenStackTenant } from '@/openstack/openstack-tenant/types';
import { createDescriptionField } from '@/resource/actions/base';
import { ResourceActionDialog } from '@/resource/actions/ResourceActionDialog';

interface CreateDnsZoneDialogProps {
  resolve: {
    resource: OpenStackTenant;
    refetch?(): void;
  };
}

export const CreateDnsZoneDialog: FC<CreateDnsZoneDialogProps> = ({
  resolve: { resource, refetch },
}) => {
  const mutation = useManagedMutation<any, any, OpenStackDnsZoneRequest>({
    mutationFn: (formData) =>
      openstackTenantsCreateDnsZone({
        path: { uuid: resource.uuid },
        body: formData,
      }),
    successMessage: translate('DNS zone creation has been scheduled.'),
    errorMessage: translate('Unable to create DNS zone.'),
    refetch,
  });

  return (
    <ResourceActionDialog
      dialogTitle={translate('Create DNS zone')}
      dialogSubtitle={
        <ScopeSubtitle label={translate('Tenant')} name={resource.name} />
      }
      formFields={[
        {
          name: 'name',
          label: translate('Domain name'),
          type: 'string',
          maxlength: 254,
          required: true,
          validate: required,
          placeholder: 'apps.example.org',
          help_text: translate(
            'Fully qualified name of the zone. The trailing dot is added when missing.',
          ),
        },
        {
          name: 'email',
          label: translate('Contact email'),
          type: 'string',
          maxlength: 254,
          required: true,
          validate: [required, email],
          placeholder: 'hostmaster@example.org',
          help_text: translate('Published in the zone’s SOA record.'),
        },
        {
          name: 'ttl',
          label: translate('Default TTL'),
          type: 'integer',
          minValue: 0,
          unit: translate('seconds'),
          help_text: translate(
            'Time to live of records that set none. Empty uses Designate’s default.',
          ),
        },
        createDescriptionField(),
      ]}
      initialValues={{ ttl: 3600 }}
      dialogSubmitLabel={translate('Create')}
      submitForm={mutation.mutateAsync}
    />
  );
};
