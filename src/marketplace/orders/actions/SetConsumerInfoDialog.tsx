import { EnvelopeIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Form } from 'react-final-form';
import {
  marketplaceOrdersSetConsumerInfo,
  type OrderConsumerInfoRequest,
  type OrderDetails,
} from 'waldur-js-client';

import { formDataOptions } from '@/core/api';
import { MarkdownGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import {
  type OrderMessageAttachment,
  OrderMessageAttachmentField,
  serializeOrderMessageAttachment,
} from './OrderMessageAttachmentField';

type ConsumerInfoFormData = Omit<
  OrderConsumerInfoRequest,
  'consumer_message_attachment'
> & { consumer_message_attachment?: OrderMessageAttachment };

interface SetConsumerInfoDialogProps {
  resolve: {
    order: OrderDetails;
    refetch?: () => void | Promise<void>;
  };
}

export const SetConsumerInfoDialog: FC<SetConsumerInfoDialogProps> = ({
  resolve,
}) => {
  const setConsumerMutation = useManagedMutation<
    any,
    any,
    ConsumerInfoFormData
  >({
    mutationFn: async (formData) => {
      await marketplaceOrdersSetConsumerInfo({
        path: { uuid: resolve.order.uuid },
        body: {
          consumer_message: formData.consumer_message,
          consumer_message_attachment: serializeOrderMessageAttachment(
            formData.consumer_message_attachment,
          ),
        },
        ...formDataOptions,
      });
    },
    successMessage: translate('Response has been sent.'),
    errorMessage: translate('Unable to send response.'),
    refetch: resolve.refetch,
  });

  const initialValues = {
    consumer_message: resolve.order.consumer_message || '',
  };

  return (
    <Form
      onSubmit={(values) => setConsumerMutation.mutate(values)}
      initialValues={initialValues}
      render={({ handleSubmit }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Respond to provider')}
            iconNode={<EnvelopeIcon weight="bold" />}
            iconColor="info"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={setConsumerMutation.isPending}
                  label={translate('Send')}
                  variant="primary"
                />
              </>
            }
          >
            <MarkdownGroup
              name="consumer_message"
              placeholder={translate('Enter a message for the provider...')}
              label={translate('Message')}
            />
            <OrderMessageAttachmentField
              name="consumer_message_attachment"
              current={resolve.order.consumer_message_attachment}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
