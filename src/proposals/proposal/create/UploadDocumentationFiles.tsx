import { useMutation } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';
import { FileRejection } from 'react-dropzone';
import {
  proposalProposalsDetachDocuments,
  ProposalDocumentation,
} from 'waldur-js-client';

import { formatDocumentFormats, getDocumentAccept } from 'waldur-proposals';
import { FormText } from 'waldur-ui';

import { UploadContainer } from '@/form/upload/UploadContainer';
import { translate } from '@/i18n';
import { useConfirmApplicantChange } from '@/proposals/proposal/actingForApplicant';
import { useNotify } from '@/store/notify';

import { DocumentationFiles } from './DocumentationFiles';
import { screenNewFiles } from './documentDuplicates';

const MAX_SIZE_MB = 25;

/**
 * Why each file was refused before it reached the list, one sentence per
 * file: the formats the call takes, or the size limit.
 */
const describeRejectedFiles = (
  rejections: FileRejection[],
  formats: string,
): string =>
  rejections
    .map(({ file, errors }) => {
      const codes = errors.map((error) => error.code);
      if (codes.includes('file-invalid-type')) {
        return translate(
          '{file} was not added: its format is not accepted. Accepted formats: {formats}.',
          { file: file.name, formats },
        );
      }
      if (codes.includes('file-too-large')) {
        return translate('{file} was not added: it is larger than {size} MB.', {
          file: file.name,
          size: MAX_SIZE_MB,
        });
      }
      return translate('{file} was not added: {reason}', {
        file: file.name,
        reason: errors.map((error) => error.message).join(' '),
      });
    })
    .join(' ');

/** A file the backend would not take on the last save, and why, as it
 * wrote it. */
export interface RefusedDocument {
  name: string;
  reason?: string;
}

export const UploadDocumentationFiles = (props) => {
  const { showErrorResponse, showError, showSuccess } = useNotify();
  // Hashing takes a moment: the files are added to the list as it stands
  // then, not as it stood when they were dropped.
  const pendingRef = useRef<FileList | File[] | undefined>(undefined);
  pendingRef.current = props.input.value || undefined;
  const pending = () =>
    pendingRef.current ? Array.from(pendingRef.current) : [];

  // A file already on the proposal, attached or pending, is refused at once
  // and by content, whatever its name: the backend would refuse it at save.
  // Drops are screened one after another, and each updates the list at once,
  // so a second drop sees the first one's files before the form re-renders.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const screenDrop = async (newFiles: File[]) => {
    const { accepted, refused } = await screenNewFiles(
      newFiles,
      pending(),
      props.proposal.supporting_documentation ?? [],
    );
    if (refused.length) showError(refused.join(' '));
    if (accepted.length) {
      const next = [...pending(), ...accepted];
      pendingRef.current = next;
      props.input.onChange(next);
    }
  };
  const handleDrop = (newFiles: File[]) => {
    queueRef.current = queueRef.current
      .then(() => screenDrop(newFiles))
      .catch(() => undefined);
    return queueRef.current;
  };

  const { mutate: deleteDocument } = useMutation({
    mutationFn: async (docUuid: string) => {
      await proposalProposalsDetachDocuments({
        path: { uuid: props.proposal.uuid },
        body: { documents: [docUuid] },
      });
    },
    onSuccess: () => {
      showSuccess(translate('Document removed successfully'));
      if (props.refetch) {
        props.refetch();
      }
    },
    onError: (error: any) => {
      showErrorResponse(error, translate('Failed to remove document'));
    },
  });

  // Counted in PDF only, so said only where the call takes PDF.
  const formats = props.formats as string[] | undefined;
  const pageLimit: number | null | undefined =
    !formats?.length || formats.includes('pdf') ? props.maxPdfPages : undefined;

  const confirmChange = useConfirmApplicantChange(props.proposal);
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

  return (
    <>
      <UploadContainer
        onDrop={handleDrop}
        // A file the picker refuses would otherwise vanish without a word.
        onDropRejected={(rejections) =>
          showError(
            describeRejectedFiles(
              rejections,
              formatDocumentFormats(props.formats),
            ),
          )
        }
        message={
          pageLimit
            ? translate('{formats} (max. 25 MB, PDF max. {count} pages)', {
                formats: formatDocumentFormats(props.formats),
                count: pageLimit,
              })
            : translate('{formats} (max. 25 MB)', {
                formats: formatDocumentFormats(props.formats),
              })
        }
        multiple={true}
        maxSize={MAX_SIZE_MB * 1024 * 1024}
        // The formats the call accepts: the backend refuses any other.
        accept={getDocumentAccept(props.formats)}
      />

      {/* Files the last save could not attach: they are no longer listed,
          so they are named here, with why. */}
      {(props.refused as RefusedDocument[] | undefined)?.map(
        ({ name, reason }) => (
          <FormText
            key={name}
            as="div"
            variant="danger"
            data-testid="refused-document"
          >
            {reason
              ? translate('{file} was not attached. {reason}', {
                  file: name,
                  reason,
                })
              : translate('{file} was not attached', { file: name })}
          </FormText>
        ),
      )}
      <DocumentationFiles
        files={props.proposal.supporting_documentation}
        pending={props.input.value}
        onChange={props.input.onChange}
        onDeleteExisting={handleDeleteExisting}
      />
    </>
  );
};
