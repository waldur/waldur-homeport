import { FC } from 'react';
import {
  OpenStackDnsRecordSet,
  openstackDnsRecordsetsPartialUpdate,
} from 'waldur-js-client';

import { translate } from '@/i18n';
import { createDescriptionField } from '@/resource/actions/base';
import { ActionDialogProps } from '@/resource/actions/types';
import { UpdateResourceDialog } from '@/resource/actions/UpdateResourceDialog';

import { recordsToText, textToRecords, validateRecordsText } from './utils';

export const EditRecordSetDialog: FC<
  ActionDialogProps<OpenStackDnsRecordSet>
> = ({ resolve: { resource, refetch } }) => (
  <UpdateResourceDialog
    fields={[
      {
        name: 'records',
        label: translate('{type} records', { type: resource.record_type }),
        type: 'text',
        maxlength: 16384,
        required: true,
        validate: validateRecordsText,
        help_text: translate('One record per line.'),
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
    resource={resource}
    initialValues={{
      records: recordsToText(resource.records),
      ttl: resource.ttl,
      description: resource.description,
    }}
    updateResource={(uuid, { records, ttl, ...body }) =>
      openstackDnsRecordsetsPartialUpdate({
        path: { uuid },
        body: {
          ...body,
          records: textToRecords(records),
          // A cleared field means the zone's TTL again.
          ttl: ttl === undefined || ttl === '' ? null : ttl,
        },
      })
    }
    verboseName={translate('DNS record')}
    refetch={refetch}
  />
);
