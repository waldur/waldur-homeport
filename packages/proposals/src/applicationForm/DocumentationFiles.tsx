import { AttachmentsList } from 'waldur-form';
import { ProposalDocumentation } from 'waldur-js-client';

import { documentDisplayName } from '../files';

/** An attached document under the name it was uploaded with. */
export const toAttachment = <T extends ProposalDocumentation>(file: T): T => ({
  ...file,
  file_name: documentDisplayName(file.file_name),
});

/** The documents attached to a proposal, each to open or download. */
export const DocumentationFiles = ({
  files,
}: {
  files: ProposalDocumentation[];
}) =>
  files?.length > 0 ? (
    <AttachmentsList attachments={files.map(toAttachment)} className="mb-2.5" />
  ) : null;
