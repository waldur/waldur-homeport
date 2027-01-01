import { FC } from 'react';
import { Field } from 'react-final-form';

import { fileSerializer } from '@/core/api';
import { FormGroup } from '@/form';
import { AttachmentItem } from '@/form/upload/AttachmentItem';
import { UploadContainer } from '@/form/upload/UploadContainer';
import { translate } from '@/i18n';

/**
 * The field's value: the picked file, null when the file sent earlier is to be
 * removed, and nothing when it is left as it is.
 */
export type OrderMessageAttachment = File[] | null | undefined;

/** What to send for it: an empty value removes the file, undefined keeps it. */
export const serializeOrderMessageAttachment = (
  value: OrderMessageAttachment,
) => fileSerializer(value === null ? null : value?.[0]);

interface OrderMessageAttachmentFieldProps {
  name: string;
  /** The address of the file sent earlier, if any. */
  current?: string | null;
}

/** The PDF of a message about an order, in both directions. */
export const OrderMessageAttachmentField: FC<
  OrderMessageAttachmentFieldProps
> = ({ name, current }) => (
  <FormGroup label={translate('Attachment (PDF)')}>
    <Field<OrderMessageAttachment> name={name} allowNull>
      {({ input }) => {
        const picked = input.value?.[0];
        return (
          <>
            <UploadContainer
              onDrop={(files) => files.length > 0 && input.onChange(files)}
              message={translate('PDF (max. 10 MB)')}
              accept={{ 'application/pdf': ['.pdf'] }}
              multiple={false}
              maxSize={10 * 1024 * 1024}
            />
            {picked ? (
              <AttachmentItem
                attachment={{
                  file: picked,
                  file_name: picked.name,
                  file_size: picked.size,
                  mime_type: picked.type,
                }}
                onDelete={() => input.onChange(undefined)}
              />
            ) : (
              current &&
              input.value !== null && (
                <AttachmentItem
                  attachment={{
                    file: current,
                    // The address ends in an id, not in the file's name.
                    file_name: translate('PDF file'),
                    mime_type: 'application/pdf',
                  }}
                  onDelete={() => input.onChange(null)}
                />
              )
            )}
          </>
        );
      }}
    </Field>
  </FormGroup>
);
