import {
  GearSixIcon,
  ListChecksIcon,
  PencilSimpleIcon,
} from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC } from 'react';

import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import {
  canAccessCallManagement,
  canOpenCallEditPage,
} from '@/proposals/utils';
import { CALL_VALIDATION_STATE } from '@/proposals/workflow-check/WorkflowCheckPanel';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsMenu } from '@/table/ActionsDropdown';
import { useUser } from '@/workspace/hooks';

/** From a proposal to its call's pages, each for those it admits. */
export const ProposalCallMenu: FC<{ call?: Call }> = ({ call }) => {
  const user = useUser();
  const router = useRouter();

  // Whoever may open the Manage page may open the Edit page too.
  if (!call || !canOpenCallEditPage(user, call)) return null;

  const open = (state: string) => () =>
    router.stateService.go(state, { call_uuid: call.uuid });

  return (
    <ActionsMenu
      toggle="labeled"
      side="bottom"
      label={translate('Call')}
      toggleClassName=""
    >
      {canAccessCallManagement(user, call) && (
        <>
          <ActionItem
            title={translate('Manage')}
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
      <ActionItem
        title={translate('Edit')}
        action={open('protected-call.main')}
        iconNode={<PencilSimpleIcon weight="bold" />}
      />
    </ActionsMenu>
  );
};
