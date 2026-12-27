import { PathIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';

import { lazyComponent } from '@/core/lazyComponent';
import { OWN_ERROR_STATE } from '@/core/queryRetry';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { ActionItem } from '@/resource/actions/ActionItem';

import { Proposal } from '../types';
import {
  fetchProposalWorkflowStates,
  proposalWorkflowStatesKey,
} from '../workflow/queries';

const ChangeEvaluationTrackDialog = lazyComponent(() =>
  import('./create/ChangeEvaluationTrackDialog').then((module) => ({
    default: module.ChangeEvaluationTrackDialog,
  })),
);

interface ChangeEvaluationTrackActionProps {
  row: Proposal;
  refetch(): void;
  /** Why nothing on the call changes any more, when it is archived. */
  archived?: string;
}

/**
 * Moves a proposal to another evaluation track from its row menu. The menu
 * mounts its items as it opens, so the steps are asked for then, for this
 * one proposal: the backend says on them whether the track can still change.
 */
export const ChangeEvaluationTrackAction: FC<
  ChangeEvaluationTrackActionProps
> = ({ row, refetch, archived }) => {
  const { openDialog } = useModal();
  const {
    data: steps,
    isLoading,
    isError,
  } = useQuery({
    queryKey: proposalWorkflowStatesKey(row.uuid),
    queryFn: () => fetchProposalWorkflowStates(row.uuid),
    enabled: !archived,
    retry: false,
    // A failure greys the item out instead of leaving the list.
    meta: OWN_ERROR_STATE,
  });
  const tracks = steps?.find(
    (step) => step.evaluation_track_changeable,
  )?.evaluation_tracks;

  const getBlocker = () => {
    if (archived) return archived;
    if (isLoading) return translate('Loading');
    if (isError) return translate('Unable to load the evaluation tracks.');
    if (!tracks?.length) {
      return translate(
        'The track can change only until the proposal has passed the steps right after the check that set it.',
      );
    }
    return undefined;
  };
  const blocker = getBlocker();

  return (
    <ActionItem
      title={translate('Change evaluation track')}
      disabled={Boolean(blocker)}
      tooltip={blocker}
      action={() =>
        openDialog(ChangeEvaluationTrackDialog, {
          resolve: { proposal: row, tracks, refetch },
        })
      }
      iconNode={<PathIcon weight="bold" />}
    />
  );
};
