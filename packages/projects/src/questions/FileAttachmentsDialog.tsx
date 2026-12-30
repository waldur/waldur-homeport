import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, CloseDialogButton, ModalDialog } from 'waldur-ui';

import { downloadMediaFile, FileAttachment } from '../files';

interface FileAttachmentsDialogProps {
  resolve: {
    files: FileAttachment[];
  };
}

export const FileAttachmentsDialog: FC<FileAttachmentsDialogProps> = ({
  resolve,
}) => (
  <ModalDialog
    title={translate('File attachments')}
    footer={<CloseDialogButton />}
  >
    <div className="flex flex-col gap-2.5">
      {resolve.files.map((file) => (
        <BaseButton
          key={file.stored_file_id}
          variant="text-primary"
          className="text-start self-start"
          onClick={() => downloadMediaFile(file.stored_file_id, file.name)}
          label={file.name}
        />
      ))}
    </div>
  </ModalDialog>
);
