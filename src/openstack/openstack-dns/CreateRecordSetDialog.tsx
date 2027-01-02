import { FC } from 'react';
import {
  OpenStackDnsZone,
  RecordTypeEnum,
  openstackDnsZonesCreateRecordset,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import { translate } from '@/i18n';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { createDescriptionField } from '@/resource/actions/base';
import { ResourceActionDialog } from '@/resource/actions/ResourceActionDialog';

import { getRecordTypeOptions } from './recordTypes';
import { textToRecords, validateRecordsText } from './utils';

interface CreateRecordSetDialogProps {
  resolve: {
    resource: OpenStackDnsZone;
    refetch?(): void;
  };
}

interface FormData {
  name: string;
  record_type: RecordTypeEnum;
  records: string;
  ttl?: number;
  description?: string;
}

export const CreateRecordSetDialog: FC<CreateRecordSetDialogProps> = ({
  resolve: { resource, refetch },
}) => {
  const mutation = useManagedMutation<any, any, FormData>({
    mutationFn: ({ records, ...formData }) =>
      openstackDnsZonesCreateRecordset({
        path: { uuid: resource.uuid },
        body: { ...formData, records: textToRecords(records) },
      }),
    successMessage: translate('Record creation has been scheduled.'),
    errorMessage: translate('Unable to create record.'),
    refetch,
  });

  return (
    <ResourceActionDialog
      dialogTitle={translate('Add DNS record')}
      dialogSubtitle={
        <ScopeSubtitle label={translate('Zone')} name={resource.name} />
      }
      formFields={[
        {
          name: 'name',
          label: translate('Name'),
          type: 'string',
          maxlength: 254,
          required: true,
          validate: required,
          placeholder: 'www',
          help_text: translate(
            'A name in the zone, such as www, or @ for the zone itself.',
          ),
        },
        {
          name: 'record_type',
          label: translate('Type'),
          type: 'select',
          options: getRecordTypeOptions(),
          required: true,
          validate: required,
        },
        {
          name: 'records',
          label: translate('Records'),
          type: 'text',
          maxlength: 16384,
          required: true,
          validate: validateRecordsText,
          help_text: translate(
            'One per line: addresses for A and AAAA, a name for CNAME, quoted text for TXT, priority and host for MX (10 mail.example.org.), priority, weight, port and host for SRV (10 5 443 host.example.org.), flags, tag and value for CAA (0 issue "letsencrypt.org").',
          ),
        },
        {
          name: 'ttl',
          label: translate('TTL'),
          type: 'integer',
          minValue: 0,
          unit: translate('seconds'),
          help_text: translate('Empty uses the zone’s default TTL.'),
        },
        createDescriptionField(),
      ]}
      initialValues={{ record_type: 'A' }}
      dialogSubmitLabel={translate('Create')}
      submitForm={mutation.mutateAsync}
    />
  );
};
