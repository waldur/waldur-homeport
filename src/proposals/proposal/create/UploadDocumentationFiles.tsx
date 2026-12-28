import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  Proposal,
  proposalProposalsDetachDocuments,
  ProposalDocumentation,
} from 'waldur-js-client';

import {
  DocumentFormat,
  DocumentsInput,
  DocumentsUpload,
  RefusedDocument,
} from 'waldur-proposals';

import { AttachmentItem } from '@/form/upload/AttachmentItem';
import { translate } from '@/i18n';
import { useConfirmApplicantChange } from '@/proposals/proposal/actingForApplicant';
import { useNotify } from '@/store/notify';

import { toAttachment } from './DocumentationFiles';

interface UploadDocumentationFilesProps {
  input: DocumentsInput;
  proposal: Pick<Proposal, 'uuid' | 'supporting_documentation'> &
    Parameters<typeof useConfirmApplicantChange>[0];
  refetch?(): void;
  refused?: RefusedDocument[];
  formats?: DocumentFormat[];
  maxPdfPages?: number | null;
  minimum?: number;
}

/** The upload of a proposal, which also lists what it holds and removes it. */
export const UploadDocumentationFiles = ({
  proposal,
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

  const confirmChange = useConfirmApplicantChange(proposal);
  const handleDeleteExisting = useCallback(
    async (file: ProposalDocumentation) => {
      const confirmed = await confirmChange(
        translate('Remove {file} from the proposal.', {
          file: file.file_name,
        }),
      );
      if (confirmed) deleteDocument(file.uuid);
    },
    [confirmChange, deleteDocument],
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
