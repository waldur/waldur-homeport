import { ProposalDocumentation } from 'waldur-js-client';

import { documentDisplayName } from 'waldur-proposals';

import { AttachmentsList } from '@/form/upload/AttachmentsList';

/** An attached document under the name it was uploaded with. */
export const toAttachment = <T extends ProposalDocumentation>(file: T): T => ({
  ...file,
  file_name: documentDisplayName(file.file_name),
});

export const DocumentationFiles = ({
  files,
}: {
  files: ProposalDocumentation[];
}) =>
  files?.length > 0 ? (
    <AttachmentsList attachments={files.map(toAttachment)} className="mb-2.5" />
  ) : null;
