import { EnvelopeIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Form } from 'react-final-form';
import {
  marketplaceOrdersSetProviderInfo,
  OrderDetails,
  OrderProviderInfoRequest,
} from 'waldur-js-client';

import { formDataOptions } from '@/core/api';
import { MarkdownGroup, SubmitButton, StringGroup } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import {
  TABLE_MARKETPLACE_ORDERS,
  TABLE_PENDING_PROVIDER_PUBLIC_ORDERS,
  TABLE_PENDING_PUBLIC_ORDERS,
  TABLE_PUBLIC_ORDERS,
} from '../list/constants';

import {
  type OrderMessageAttachment,
  OrderMessageAttachmentField,
  serializeOrderMessageAttachment,
} from './OrderMessageAttachmentField';

type ProviderInfoFormData = Omit<
  OrderProviderInfoRequest,
  'provider_message_attachment'
> & { provider_message_attachment?: OrderMessageAttachment };

interface SetProviderInfoDialogProps {
  resolve: {
    order: OrderDetails;
    refetch?: () => void | Promise<void>;
  };
}

export const SetProviderInfoDialog: FC<SetProviderInfoDialogProps> = ({
  resolve,
}) => {
  const providerMutation = useManagedMutation<any, any, ProviderInfoFormData>({
    mutationFn: (formData) =>
      marketplaceOrdersSetProviderInfo({
        path: { uuid: resolve.order.uuid },
        body: {
          provider_message: formData.provider_message,
          provider_message_url: formData.provider_message_url || '',
          provider_message_attachment: serializeOrderMessageAttachment(
            formData.provider_message_attachment,
          ),
        },
        ...formDataOptions,
      }),
    successMessage: translate('Provider info has been saved.'),
    errorMessage: translate('Unable to save provider info.'),
    refetch: resolve.refetch,
    invalidateQueries: [
      { queryKey: ['table', TABLE_MARKETPLACE_ORDERS] },
      { queryKey: ['table', TABLE_PUBLIC_ORDERS] },
      { queryKey: ['table', TABLE_PENDING_PUBLIC_ORDERS] },
      { queryKey: ['table', TABLE_PENDING_PROVIDER_PUBLIC_ORDERS] },
      { queryKey: ['OrderDetails', resolve.order.uuid] },
    ],
  });

  const initialValues = {
    provider_message: resolve.order.provider_message || '',
    provider_message_url: resolve.order.provider_message_url || '',
  };

  return (
    <Form
      onSubmit={(values) => providerMutation.mutate(values)}
      initialValues={initialValues}
      render={({ handleSubmit }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Send info to customer')}
            iconNode={<EnvelopeIcon weight="bold" />}
            iconColor="info"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={providerMutation.isPending}
                  label={translate('Send')}
                  variant="primary"
                />
              </>
            }
          >
            <MarkdownGroup
              name="provider_message"
              placeholder={translate('Enter a message for the customer...')}
              label={translate('Message')}
            />
            <StringGroup
              name="provider_message_url"
              placeholder="https://"
              label={translate('URL')}
            />
            <OrderMessageAttachmentField
              name="provider_message_attachment"
              current={resolve.order.provider_message_attachment}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
