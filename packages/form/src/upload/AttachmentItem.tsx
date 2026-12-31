import {
  DownloadSimpleIcon,
  FileIcon,
  TrashIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { FC } from 'react';
import { formatDateTime, formatFilesize, translate } from 'waldur-i18n-runtime';
import { useNotify } from 'waldur-notifications';
import { BaseButton, LoadingSpinner, useModal } from 'waldur-ui';

import { AttachmentCard } from './AttachmentCard';
import { AttachmentModal } from './AttachmentModal';
import { decodeFileName } from './decodeFileName';
import { downloadFile, FileDownloader } from './FileDownloader';
import { ImageFetcher } from './ImageFetcher';
import { Attachment } from './types';

interface AttachmentItemProps {
  attachment: Attachment;
  error?: any;
  onDelete?(attachment): void;
  isDeleting?: boolean;
  iconSize?: number;
  /** A download button, as on the import template card, for a read-only file. */
  downloadable?: boolean;
}

export const AttachmentItem: FC<AttachmentItemProps> = ({
  attachment,
  error,
  onDelete,
  isDeleting,
  iconSize = 22,
  downloadable,
}) => {
  const { openDialog } = useModal();
  const { showErrorResponse } = useNotify();
  const openModal = () =>
    openDialog(AttachmentModal, {
      resolve: { attachment },
    });

  const fileName = decodeFileName(attachment.file_name);

  const thumb = !attachment.file ? (
    <WarningIcon size={iconSize} className="text-quinary" weight="bold" />
  ) : attachment.file instanceof File ? (
    <FileIcon size={iconSize} weight="bold" />
  ) : attachment.mime_type?.startsWith('image') ? (
    <button
      type="button"
      className="bg-transparent border-0 p-0 m-0 cursor-pointer text-quaternary hover:text-brand inline-flex"
      onClick={openModal}
    >
      <ImageFetcher
        url={attachment.file}
        name={fileName}
        thumb
        iconSize={iconSize}
      />
    </button>
  ) : (
    <FileDownloader url={attachment.file} name={fileName} size={iconSize} />
  );

  const meta = [
    attachment.file_size ? formatFilesize(attachment.file_size, 'B') : '',
    attachment.created ? formatDateTime(attachment.created) : '',
  ]
    .filter(Boolean)
    .join(' - ');

  return (
    <AttachmentCard
      error={Boolean(error)}
      overlay={
        isDeleting ? (
          <LoadingSpinner size={iconSize} className="text-brand" />
        ) : null
      }
      thumb={thumb}
      title={attachment.file ? fileName : translate('Attachment is broken.')}
      subtitle={attachment.file ? meta : undefined}
      bodyClassName={attachment.file ? undefined : 'self-center'}
      actions={
        onDelete ? (
          <BaseButton
            iconNode={<TrashIcon weight="bold" />}
            tooltip={translate('Delete attachment')}
            onClick={() => onDelete(attachment)}
            variant="text-danger"
            size="sm"
          />
        ) : downloadable && typeof attachment.file === 'string' ? (
          <BaseButton
            iconNode={<DownloadSimpleIcon weight="bold" />}
            tooltip={translate('Download')}
            onClick={() =>
              downloadFile(attachment.file as string, fileName).catch((error) =>
                showErrorResponse(error, translate('File download failed')),
              )
            }
            variant="text-primary"
            size="sm"
          />
        ) : null
      }
    />
  );
};
