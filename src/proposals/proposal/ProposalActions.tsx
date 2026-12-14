import {
  CircleNotchIcon,
  GearSixIcon,
  ListChecksIcon,
  PencilSimpleIcon,
} from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC, useState } from 'react';

import { getButtonIconSize, Menu } from 'waldur-ui';

import { translate } from '@/i18n';
import { Call, Proposal } from '@/proposals/types';
import {
  canAccessCallManagement,
  canOpenCallEditPage,
} from '@/proposals/utils';
import { CALL_VALIDATION_STATE } from '@/proposals/workflow-check/WorkflowCheckPanel';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsMenu } from '@/table/ActionsDropdown';
import { useUser } from '@/workspace/hooks';

import { DownloadProposalPdfAction } from './DownloadProposalPdfAction';
import { ProposalPreviewAction } from './preview/ProposalPreviewAction';

/** The call team's actions on a proposal, and the way to its call's pages. */
export const ProposalActions: FC<{ proposal: Proposal; call?: Call }> = ({
  proposal,
  call,
}) => {
  const user = useUser();
  const router = useRouter();
  const [preparingPdf, setPreparingPdf] = useState(false);

  const open = (state: string) => () =>
    router.stateService.go(state, { call_uuid: call.uuid });

  return (
    <ActionsMenu
      toggle="labeled"
      side="bottom"
      label={
        preparingPdf ? (
          <>
            {/* The library's loading indicator: a brand arc, no track. */}
            <CircleNotchIcon
              size={getButtonIconSize()}
              weight="bold"
              className="shrink-0 animate-spin text-[var(--fg-brand-primary)]"
              aria-hidden
            />
            {translate('Actions')}
          </>
        ) : undefined
      }
    >
      {call && canAccessCallManagement(user, call) && (
        <>
          <ActionItem
            title={translate('Manage call')}
            action={open('protected-call.manage')}
            iconNode={<GearSixIcon weight="bold" />}
          />
          <ActionItem
            title={translate('Validation')}
            action={open(CALL_VALIDATION_STATE)}
            iconNode={<ListChecksIcon weight="bold" />}
          />
        </>
      )}
      {/* Whoever may open the Manage page may open the Edit page too. */}
      {call && canOpenCallEditPage(user, call) && (
        <>
          <ActionItem
            title={translate('Edit call')}
            action={open('protected-call.main')}
            iconNode={<PencilSimpleIcon weight="bold" />}
          />
          <Menu.Separator className="border-secondary" />
        </>
      )}
      {proposal.state !== 'draft' && (
        <ProposalPreviewAction proposal={proposal} />
      )}
      <DownloadProposalPdfAction
        proposal={proposal}
        onPreparingChange={setPreparingPdf}
      />
    </ActionsMenu>
  );
};
