import { FC } from 'react';
import {
  OpenStackDnsZone,
  openstackDnsZonesPartialUpdate,
} from 'waldur-js-client';

import { email, required } from '@/core/validators';
import { translate } from '@/i18n';
import { createDescriptionField } from '@/resource/actions/base';
import { ActionDialogProps } from '@/resource/actions/types';
import { UpdateResourceDialog } from '@/resource/actions/UpdateResourceDialog';

export const EditDnsZoneDialog: FC<ActionDialogProps<OpenStackDnsZone>> = ({
  resolve: { resource, refetch },
}) => (
  <UpdateResourceDialog
    fields={[
      {
        name: 'email',
        label: translate('Contact email'),
        type: 'string',
        maxlength: 254,
        required: true,
        validate: [required, email],
      },
      {
        name: 'ttl',
        label: translate('Default TTL'),
        type: 'integer',
        minValue: 0,
        unit: translate('seconds'),
        // Designate keeps a TTL for every zone: it can be changed, not cleared.
        required: true,
        validate: required,
      },
      createDescriptionField(),
    ]}
    resource={resource}
    initialValues={{
      email: resource.email,
      ttl: resource.ttl,
      description: resource.description,
    }}
    updateResource={(uuid, body) =>
      openstackDnsZonesPartialUpdate({ path: { uuid }, body })
    }
    verboseName={translate('DNS zone')}
    refetch={refetch}
  />
);
