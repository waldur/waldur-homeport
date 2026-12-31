import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';
import { AttachmentItem } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  Proposal,
  proposalProposalsDetachDocuments,
  ProposalDocumentation,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';

import { DocumentFormat } from '../configuration/documentFormats';

import { toAttachment } from './DocumentationFiles';
import {
  DocumentsInput,
  DocumentsUpload,
  RefusedDocument,
} from './DocumentsUpload';

interface UploadDocumentationFilesProps {
  input: DocumentsInput;
  proposal: Pick<Proposal, 'uuid' | 'supporting_documentation'>;
  /**
   * Asked before an attached document is removed, with what is about to
   * happen; the document stays unless it resolves to true. Without it the
   * document is removed at once.
   */
  confirmRemoval?(what: string): Promise<boolean>;
  refetch?(): void;
  refused?: RefusedDocument[];
  formats?: DocumentFormat[];
  maxPdfPages?: number | null;
  minimum?: number;
}

/** The upload of a proposal, which also lists what it holds and removes it. */
export const UploadDocumentationFiles = ({
  proposal,
  confirmRemoval,
  refetch,
  ...props
}: UploadDocumentationFilesProps) => {
  const { showErrorResponse, showSuccess } = useNotify();
  const { mutate: deleteDocument } = useMutation({
    mutationFn: async (docUuid: string) => {
      await proposalProposalsDetachDocuments({
        path: { uuid: proposal.uuid },
        body: { documents: [docUuid] },
      });
    },
    onSuccess: () => {
      showSuccess(translate('Document removed successfully'));
      refetch?.();
    },
    onError: (error: any) => {
      showErrorResponse(error, translate('Failed to remove document'));
    },
  });

  const handleDeleteExisting = useCallback(
    async (file: ProposalDocumentation) => {
      const confirmed = confirmRemoval
        ? await confirmRemoval(
            translate('Remove {file} from the proposal.', {
              file: file.file_name,
            }),
          )
        : true;
      if (confirmed) deleteDocument(file.uuid);
    },
    [confirmRemoval, deleteDocument],
  );

  const attached = proposal.supporting_documentation ?? [];
  return (
    <DocumentsUpload
      {...props}
      attached={attached}
      attachedItems={
        attached.length > 0 &&
        attached.map((file) => {
          const attachment = toAttachment(file);
          return (
            <li key={file.uuid ?? file.file_name}>
              <AttachmentItem
                attachment={attachment}
                onDelete={() => handleDeleteExisting(attachment)}
              />
            </li>
          );
        })
      }
    />
  );
};
