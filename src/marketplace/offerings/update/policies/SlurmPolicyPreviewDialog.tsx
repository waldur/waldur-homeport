import { useQuery } from '@tanstack/react-query';
import { FC, useState } from 'react';
import {
  LimitTypeEnum,
  Resource,
  marketplaceResourcesList,
  ProviderOfferingDetails as Offering,
} from 'waldur-js-client';

import { FormField, FormLabel, FormText } from 'waldur-ui';

import { SelectField } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';

import { SlurmPolicyPreview } from './SlurmPolicyPreview';

interface SlurmPolicyPreviewDialogProps {
  resolve: {
    formValues: {
      limit_type?: LimitTypeEnum;
      grace_ratio?: number;
      carryover_factor?: number;
      carryover_enabled?: boolean;
    };
    offering: Offering;
  };
}

export const SlurmPolicyPreviewDialog: FC<SlurmPolicyPreviewDialogProps> = ({
  resolve,
}) => {
  const [selectedResource, setSelectedResource] = useState<Resource | null>(
    null,
  );

  // Fetch resources for this offering
  const { data: resources, isLoading: resourcesLoading } = useQuery({
    queryKey: ['offering-resources', resolve.offering?.uuid],
    queryFn: async () => {
      if (!resolve.offering) return [];
      const response = await marketplaceResourcesList({
        query: {
          offering_uuid: [resolve.offering.uuid],
          state: ['OK', 'Erred'],
          page_size: 100,
        },
      });
      return response.data || [];
    },
    enabled: !!resolve.offering,
  });

  const resourceOptions = (resources || []).map((r: Resource) => ({
    value: r,
    label: r.name || r.uuid,
  }));

  return (
    <ModalDialog
      title={translate('Policy Impact Preview')}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      {resourceOptions.length > 0 && (
        <FormField className="mb-3">
          <FormLabel>{translate('Select Resource')}</FormLabel>
          <SelectField
            input={{
              value: selectedResource
                ? { value: selectedResource, label: selectedResource.name }
                : null,
              onChange: (option: { value: Resource } | null) =>
                setSelectedResource(option?.value || null),
              name: 'resource',
              onBlur: () => {},
              onFocus: () => {},
            }}
            meta={{}}
            options={resourceOptions}
            isClearable
            placeholder={translate('Use example values (no resource selected)')}
            isLoading={resourcesLoading}
          />
          <FormText as="div">
            {translate(
              'Select a resource to use its actual limits and usage for the preview.',
            )}
          </FormText>
        </FormField>
      )}
      <SlurmPolicyPreview
        formValues={resolve.formValues}
        resource={selectedResource}
      />
    </ModalDialog>
  );
};
