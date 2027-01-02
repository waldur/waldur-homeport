import { FC, useMemo } from 'react';
import {
  openstackDnsZonesList,
  openstackRoutersList,
  openstackTenantsCreateFloatingIp,
  type OpenStackFloatingIpRequest,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import { createLoadOptions } from '@/form/select';
import { translate } from '@/i18n';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ResourceActionDialog } from '@/resource/actions/ResourceActionDialog';

import { OpenStackTenant } from '../types';

interface CreateFloatingIpDialogProps {
  resolve: {
    resource: OpenStackTenant;
    refetch?(): void;
  };
}

interface FormData {
  router?: { url: string };
  dns_zone?: { name: string };
  dns_name?: string;
}

const DNS_LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/i;

const validateDnsName = (value: string) =>
  !value || DNS_LABEL.test(value)
    ? undefined
    : translate('A single label of letters, digits and hyphens.');

/** Whether Neutron accepts the zone as a floating IP's dns_domain: every
 * label is letters, digits and hyphens (no underscore) and the top-level
 * label is not all digits. Other zones are left out of the picker. */
export const isNeutronDnsDomain = (name?: string) => {
  const labels = (name || '').replace(/\.$/, '').split('.');
  return (
    labels.every((label) => DNS_LABEL.test(label)) &&
    !/^\d+$/.test(labels[labels.length - 1])
  );
};

/** The request body: the router when one is picked, and the DNS name and
 * zone when both are given, which Neutron publishes as an A record. */
export const toFloatingIpRequest = (
  formData: FormData,
): OpenStackFloatingIpRequest => {
  const body: OpenStackFloatingIpRequest = {};
  if (formData.router) {
    body.router = formData.router.url;
  }
  if (formData.dns_zone && formData.dns_name) {
    body.dns_name = formData.dns_name;
    body.dns_domain = formData.dns_zone.name;
  }
  return body;
};

export const CreateFloatingIpDialog: FC<CreateFloatingIpDialogProps> = ({
  resolve: { resource, refetch },
}) => {
  const mutation = useManagedMutation<any, any, FormData>({
    mutationFn: (formData) =>
      openstackTenantsCreateFloatingIp({
        path: { uuid: resource.uuid },
        body: toFloatingIpRequest(formData),
      }),
    successMessage: translate('Floating IP creation has been scheduled.'),
    errorMessage: translate('Unable to create floating IP.'),
    refetch,
  });

  const routerLoader = useMemo(
    () =>
      createLoadOptions(openstackRoutersList, 'name', {
        tenant_uuid: resource.uuid,
        state: ['OK'],
        field: ['uuid', 'url', 'name'],
      }),
    [resource.uuid],
  );

  // The tenant's zones, its own and those shared with it, that Neutron
  // accepts as a dns_domain.
  const zoneLoader = useMemo(() => {
    const loadZones = createLoadOptions(openstackDnsZonesList, 'name', {
      tenant_uuid: resource.uuid,
      state: ['OK'],
      field: ['uuid', 'name'],
    });
    return async (query: string, prevOptions: any, additional: any) => {
      const result = await loadZones(query, prevOptions, additional);
      return {
        ...result,
        options: result.options.filter((zone) => isNeutronDnsDomain(zone.name)),
      };
    };
  }, [resource.uuid]);

  return (
    <ResourceActionDialog
      dialogTitle={translate('Create floating IP')}
      dialogSubtitle={
        <ScopeSubtitle label={translate('Tenant')} name={resource.name} />
      }
      formFields={(values: FormData) => [
        {
          name: 'router',
          label: translate('Router'),
          type: 'async_select',
          loadOptions: routerLoader,
          getOptionLabel: (option) => option.name,
          getOptionValue: (option) => option.url,
          isClearable: true,
          help_text: translate(
            'Optional: allocate from the external network of this router.',
          ),
        },
        {
          name: 'dns_zone',
          label: translate('DNS zone'),
          type: 'async_select',
          loadOptions: zoneLoader,
          getOptionLabel: (option) => option.name,
          getOptionValue: (option) => option.uuid,
          isClearable: true,
          help_text: translate(
            'Optional: publish the address in this zone. It cannot be changed later.',
          ),
        },
        ...(values?.dns_zone
          ? [
              {
                name: 'dns_name',
                label: translate('DNS name'),
                type: 'string',
                maxlength: 63,
                required: true,
                validate: [required, validateDnsName],
                placeholder: 'app1',
                help_text: translate('Published as {example}.', {
                  // The zone keeps its trailing dot; the sentence ends in one.
                  example: `${values.dns_name || 'app1'}.${values.dns_zone.name.replace(/\.$/, '')}`,
                }),
              },
            ]
          : []),
      ]}
      dialogSubmitLabel={translate('Create')}
      submitForm={mutation.mutateAsync}
    />
  );
};
