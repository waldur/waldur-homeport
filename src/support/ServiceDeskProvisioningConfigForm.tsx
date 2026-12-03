import { FC } from 'react';

import {
  BooleanEditField,
  SelectEditField,
  TextEditField,
} from '@/form/editFields';
import { translate } from '@/i18n';
import { BaseProvisioningConfigSection } from '@/marketplace/offerings/update/integration/ProvisioningConfigSection';
import { OfferingEditPanelProps } from '@/marketplace/offerings/update/integration/types';

const getTicketFormatOptions = () => [
  { value: 'text', label: translate('Text: one line per option') },
  {
    value: 'yaml',
    label: translate('YAML: the whole request as one document'),
  },
];

export const ServiceDeskProvisioningConfigForm: FC<OfferingEditPanelProps> = (
  props,
) => {
  const ticketFormatOptions = getTicketFormatOptions();
  return (
    <BaseProvisioningConfigSection {...props}>
      <TextEditField
        name="secret_options.template_confirmation_comment"
        label={translate('Confirmation notification template')}
      />
      <BooleanEditField
        name="plugin_options.enable_issues_for_membership_changes"
        label={translate('Enable issues for membership changes')}
        hideLabel
      />
      <SelectEditField
        name="plugin_options.ticket_description_format"
        label={translate('Ticket description format')}
        description={translate(
          'How the service desk ticket for a new order describes the request. YAML puts the order, organization, project, resource and every option in one document, and names the sites of a Kubernetes cluster.',
        )}
        options={ticketFormatOptions}
        simpleValue
        renderValue={(value: string) =>
          (
            ticketFormatOptions.find((option) => option.value === value) ??
            ticketFormatOptions[0]
          ).label
        }
      />
    </BaseProvisioningConfigSection>
  );
};
