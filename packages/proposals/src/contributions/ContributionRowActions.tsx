import {
  ArrowUUpLeftIcon,
  CheckIcon,
  PaperPlaneTiltIcon,
  PlusIcon,
  SealCheckIcon,
  ShareFatIcon,
  XIcon,
} from '@phosphor-icons/react';
import { Children, FC, PropsWithChildren, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  ProposalWorkflowStepInstance,
  StepContribution,
} from 'waldur-js-client';
import { ActionsDropdown } from 'waldur-table';
import { BaseButton, MenuActionItem, useModal } from 'waldur-ui';

import { ProposalRef } from '../types';

import {
  actsAsOutsider,
  ContributionActLock,
  ContributionViewer,
} from './ContributionActLock';
import { contributionTitle, isContributionOpen } from './contributionText';
import { DelegateContributionDialog } from './DelegateContributionDialog';
import { SubmitContributionDialog } from './SubmitContributionDialog';
import { useAssessmentActions } from './useAssessmentActions';
import { useContributionActions } from './useContributionActions';

interface ContributionAccessOptions {
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
  viewer?: ContributionViewer | null;
  /** Whether someone off the contribution's team unlocked it on purpose. */
  unlocked?: boolean;
}

/**
 * What the viewer may do with a contribution now. Off the slot's team -- a
 * call manager, staff -- its actions stay locked until unlocked on purpose,
 * as the applicant's form does. The backend decides again.
 */
export const contributionAccess = ({
  step,
  contribution,
  viewer,
  unlocked,
}: ContributionAccessOptions) => {
  const isOpen = isContributionOpen(step, contribution);
  const outsider = actsAsOutsider(viewer, contribution);
  const locked = outsider && !unlocked;
  return {
    /** There is something to unlock, or to lock again. */
    lockable:
      outsider &&
      ((contribution.can_fill && isOpen) || contribution.can_delegate),
    fillable: contribution.can_fill && isOpen && !locked,
    canDelegate: contribution.can_delegate && !locked,
    canTakeBackOwn:
      contribution.is_additional &&
      isOpen &&
      step.status === 'active' &&
      Boolean(viewer) &&
      viewer?.uuid === contribution.contributor_uuid,
  };
};

interface ContributionRowProps extends ContributionAccessOptions {
  proposal: ProposalRef;
  /** Why nothing may be changed now: the call is archived, say. */
  disabledReason?: string;
  refetch?(): void;
}

/**
 * A contribution's actions, in its row's menu: picking and adding an
 * assessment, accepting or declining one handed on, handing it on and taking
 * it back. The page's own items go last, as children.
 */
export const ContributionRowActions: FC<
  PropsWithChildren<ContributionRowProps>
> = ({
  proposal,
  step,
  contribution,
  viewer,
  unlocked,
  disabledReason,
  refetch,
  children,
}) => {
  const { openDialog } = useModal();
  const { canDelegate, canTakeBackOwn } = contributionAccess({
    step,
    contribution,
    viewer,
    unlocked,
  });
  const { accept, decline, takeBack } = useContributionActions(
    proposal,
    contribution,
    refetch,
  );
  const assessment = useAssessmentActions(proposal, contribution, refetch);

  const items: ReactNode[] = [];
  const add = (label: string, iconNode: ReactNode, action: () => void) =>
    items.push(
      <MenuActionItem
        key={label}
        label={label}
        iconNode={iconNode}
        action={action}
        disabled={Boolean(disabledReason)}
        tooltip={disabledReason}
      />,
    );
  if (contribution.can_pick) {
    add(
      translate('Pick this assessment'),
      <SealCheckIcon weight="bold" />,
      () => assessment.pick.mutate(),
    );
  }
  if (contribution.can_add_assessment) {
    add(translate('Add your own assessment'), <PlusIcon weight="bold" />, () =>
      assessment.add.mutate(),
    );
  }
  if (canTakeBackOwn) {
    add(translate('Take back your assessment'), <XIcon weight="bold" />, () =>
      assessment.takeBackOwn.mutate(),
    );
  }
  if (contribution.can_accept) {
    add(translate('Accept'), <CheckIcon weight="bold" />, () =>
      accept.mutate(),
    );
    add(translate('Decline'), <XIcon weight="bold" />, () => decline.mutate());
  }
  if (canDelegate) {
    add(translate('Hand on'), <ShareFatIcon weight="bold" />, () =>
      openDialog(DelegateContributionDialog, {
        resolve: {
          proposal,
          contribution,
          title: contributionTitle(contribution),
          currentUserUuid: viewer?.uuid,
          refetch,
        },
      }),
    );
    if (contribution.delegate_uuid) {
      add(translate('Take back'), <ArrowUUpLeftIcon weight="bold" />, () =>
        takeBack.mutate(),
      );
    }
  }
  items.push(...Children.toArray(children));
  if (!items.length) return null;
  return (
    <ActionsDropdown row={contribution} refetch={refetch}>
      {items}
    </ActionsDropdown>
  );
};

/**
 * The end of a contribution's open row: for someone off its team, the lock;
 * for whoever may fill it in, the button submitting it, beside the page's
 * own (`formAction`, opening the step's form).
 */
export const ContributionRowFooter: FC<
  ContributionRowProps & {
    onUnlockedChange(unlocked: boolean): void;
    formAction?: ReactNode;
  }
> = ({
  proposal,
  step,
  contribution,
  viewer,
  unlocked,
  onUnlockedChange,
  disabledReason,
  refetch,
  formAction,
}) => {
  const { openDialog } = useModal();
  const { lockable, fillable } = contributionAccess({
    step,
    contribution,
    viewer,
    unlocked,
  });
  return (
    <>
      {lockable && (
        <ContributionActLock
          contribution={contribution}
          unlocked={Boolean(unlocked)}
          onChange={onUnlockedChange}
        />
      )}
      {fillable && (
        <div className="flex justify-end gap-2.5">
          {formAction}
          <BaseButton
            variant="primary"
            label={translate('Submit contribution')}
            disabled={Boolean(disabledReason)}
            disabledReason={disabledReason}
            iconNode={<PaperPlaneTiltIcon weight="bold" />}
            onClick={() =>
              openDialog(SubmitContributionDialog, {
                resolve: {
                  proposal,
                  step,
                  contribution,
                  title: contributionTitle(contribution),
                  refetch,
                },
              })
            }
          />
        </div>
      )}
    </>
  );
};
