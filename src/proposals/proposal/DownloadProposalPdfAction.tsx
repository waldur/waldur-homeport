import { FilePdfIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { ENV } from '@/core/config';
import { downloadFile } from '@/form/upload/FileDownloader';
import { translate } from '@/i18n';
import { Proposal } from '@/proposals/types';
import { ActionItem } from '@/resource/actions/ActionItem';
import { useNotify } from '@/store/notify';

interface DownloadProposalPdfActionProps {
  proposal: Pick<Proposal, 'uuid' | 'slug' | 'name'> & Partial<Proposal>;
  /** Told when the document starts and stops being prepared: the menu
   * closes on the click, so its toggle shows the progress. */
  onPreparingChange?: (preparing: boolean) => void;
}

/** The server renders the document from what the API gives the reader, so
 * the applicant team, the call team and an evaluator each get their own
 * (waldur/waldur-mastermind#681). */
const proposalPdfUrl = (uuid: string) =>
  `${ENV.apiEndpoint}api/proposal-proposals/${uuid}/pdf/`;

/** Proposals whose PDF is being rendered. Kept outside the component: the
 * menu unmounts its items when it closes, which would drop local state. */
const preparing = new Set<string>();

export const DownloadProposalPdfAction: FC<DownloadProposalPdfActionProps> = ({
  proposal,
  onPreparingChange,
}) => {
  const { showErrorResponse } = useNotify();

  const download = async () => {
    if (preparing.has(proposal.uuid)) return;
    preparing.add(proposal.uuid);
    onPreparingChange?.(true);
    try {
      await downloadFile(
        proposalPdfUrl(proposal.uuid),
        `${proposal.slug || proposal.uuid}.pdf`,
      );
    } catch (error) {
      showErrorResponse(error, translate('Unable to export the proposal.'));
    } finally {
      preparing.delete(proposal.uuid);
      onPreparingChange?.(false);
    }
  };

  return (
    <ActionItem
      title={translate('Download PDF')}
      action={download}
      iconNode={<FilePdfIcon weight="bold" />}
    />
  );
};
