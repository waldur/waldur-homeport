export {
  answerFiles,
  downloadApiFile,
  DownloadButton,
  downloadMediaFile,
  FileLink,
} from 'waldur-projects';
export type { FileAttachment } from 'waldur-projects';

/**
 * Storage's suffix for a name already taken: `_` and seven random letters
 * and digits before the extension. A word of the name is lowercase, or a
 * capitalised word, and stays: `work_package.pdf`, `cv_English.pdf`. A
 * random suffix that happens to look like a word is left too, which keeps
 * a real name whole at the cost of a rare suffix showing.
 */
const TAKEN_NAME_SUFFIX =
  /_(?![a-z]{7}\.)(?![A-Z][a-z]{6}\.)[A-Za-z0-9]{7}(?=\.[^.]+$)/;

/**
 * The name an uploaded document is shown and saved by: storage keeps it
 * under a path, and adds a suffix when the name was taken. Only that suffix
 * is dropped.
 */
export const documentDisplayName = (fileName: string) =>
  (fileName.split('/').pop() ?? fileName).replace(TAKEN_NAME_SUFFIX, '');
