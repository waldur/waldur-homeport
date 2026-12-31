import { DownloadSimpleIcon, FileIcon } from '@phosphor-icons/react';
import { ReactNode, useMemo } from 'react';
import { AttachmentCard, AttachmentCardList } from 'waldur-form';
import { formatFilesize, translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { QueryState } from 'waldur-layout';
import {
  documentDisplayName,
  DownloadButton,
  downloadApiFile,
  downloadMediaFile,
  getAnsweredForm,
  getFieldLabel,
  useCallFieldLabels,
} from 'waldur-proposals';
import { EmptyState } from 'waldur-ui';

import { formFiles } from './form';
import { useProposalChecklist } from './queries';

/** One document of the proposal, wherever the applicant attached it. */
interface ProposalDocument {
  key: string;
  name: string;
  size?: number | null;
  /** Where it was attached: the form's question, or supporting documents. */
  source: string;
  download(): Promise<void>;
}

/**
 * Each document of the proposal, with its actions. Download for now; a View
 * action joins it once the API serves documents inline
 * (waldur/waldur-mastermind#1624).
 */
const DocumentRow = ({ document }: { document: ProposalDocument }) => {
  const actions: ReactNode[] = [
    <DownloadButton
      key="download"
      variant="tertiary"
      size="sm"
      iconNode={<DownloadSimpleIcon weight="bold" />}
      label={translate('Download')}
      ariaLabel={translate('Download {file}', { file: document.name })}
      download={document.download}
    />,
  ];
  return (
    <li>
      <AttachmentCard
        thumb={<FileIcon size={22} weight="bold" />}
        title={document.name}
        subtitle={[
          document.source,
          document.size ? formatFilesize(document.size, 'B') : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={<div className="flex items-center gap-2">{actions}</div>}
        data-testid="proposal-document"
      />
    </li>
  );
};

/**
 * The proposal's documents: the files answering the application form,
 * a repeating group's included, and the supporting documentation, each to
 * download. A file kept for a question the answers now hide is not part of
 * the application and is left out, as the Application form tab leaves the
 * question out. The supporting documentation does not wait for the form:
 * it lists even when the form cannot be read.
 */
export const DocumentsTab = ({ proposal }: { proposal: Proposal }) => {
  const checklist = useProposalChecklist(proposal.uuid);
  const labels = useCallFieldLabels(proposal.call_uuid);
  const fromForm = useMemo<ProposalDocument[]>(() => {
    const form = getAnsweredForm(checklist.data?.questions ?? []);
    return formFiles(form.questions, form.meetsDependencies, (number) =>
      translate('Row {number}', { number }),
    ).map(({ file, source }, index) => ({
      // One stored file may answer two questions, or two rows.
      key: `${index}:${file.stored_file_id}`,
      name: file.name,
      size: file.size,
      source,
      download: () => downloadMediaFile(file.stored_file_id, file.name),
    }));
  }, [checklist.data]);
  const supporting = useMemo<ProposalDocument[]>(
    () =>
      (proposal.supporting_documentation ?? []).map((document) => {
        const name = documentDisplayName(document.file_name);
        return {
          key: document.uuid,
          name,
          size: document.file_size,
          source: getFieldLabel('supporting_documentation', labels),
          download: () => downloadApiFile(document.file, name),
        };
      }),
    [proposal.supporting_documentation, labels],
  );
  const documents = [...fromForm, ...supporting];
  const formPending = checklist.isLoading || checklist.isLoadingError;
  return (
    <div className="flex flex-col gap-4">
      {documents.length ? (
        <AttachmentCardList>
          {documents.map((document) => (
            <DocumentRow key={document.key} document={document} />
          ))}
        </AttachmentCardList>
      ) : null}
      {formPending ? (
        <QueryState
          query={{
            isLoading: checklist.isLoading,
            isError: checklist.isLoadingError,
            refetch: checklist.refetch,
          }}
          errorTitle={translate(
            'Could not load the files of the application form',
          )}
        >
          {null}
        </QueryState>
      ) : documents.length ? null : (
        <EmptyState size="sm" message={translate('No documents attached.')} />
      )}
    </div>
  );
};
