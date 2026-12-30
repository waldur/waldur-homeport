import {
  ArrowUUpLeftIcon,
  CheckIcon,
  PaperPlaneTiltIcon,
  PlusIcon,
  SealCheckIcon,
  ShareFatIcon,
  XIcon,
} from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import {
  ProposalWorkflowStepInstance,
  ProviderRequestedResource,
  StepContribution,
} from 'waldur-js-client';
import {
  actingForTexts,
  actsAsOutsider,
  ContributionDetails,
  contributionTitle,
  ContributionViewer,
  DelegateContributionDialog,
  isContributionOpen,
  ProposalRef,
  StepContributionsTable,
  SubmitContributionDialog,
  useAssessmentActions,
  useContributionActions,
} from 'waldur-proposals';
import { ActionsDropdown } from 'waldur-table';
import {
  AlertItem,
  MenuActionItem,
  ModalService,
  TextLink,
  useModal,
} from 'waldur-ui';

/** Still open to be filled in: its own team's, or handed to the viewer. */
const isFillable = (
  row: StepContribution,
  step: ProposalWorkflowStepInstance,
) => row.can_fill && isContributionOpen(step, row);

interface RowContext {
  proposal: ProposalRef;
  step: ProposalWorkflowStepInstance;
  viewer?: ContributionViewer | null;
  /** Where the step's form is filled in, on the portal's proposal page. */
  formHref?: string;
  refetch(): void;
}

/**
 * What the desk adds below a contribution's shared details: the form's
 * unanswered questions and, off the team, that it is theirs.
 */
const RowDetails = ({
  row,
  step,
  requested,
  formHref,
  fillable,
  outsider,
}: {
  row: StepContribution;
  step: ProposalWorkflowStepInstance;
  requested?: ProviderRequestedResource[];
  formHref?: string;
  fillable: boolean;
  outsider: boolean;
}) => {
  const unanswered = row.unanswered_required_count ?? 0;
  return (
    <ContributionDetails
      step={step}
      contribution={row}
      requested={requested}
      fillable={fillable}
    >
      {fillable && unanswered > 0 ? (
        <AlertItem
          variant="warning"
          type="floating"
          title={translate(
            '{count} required questions of the form are unanswered',
            { count: unanswered },
          )}
          body={
            formHref ? (
              <TextLink to={formHref}>{translate('Fill in the form')}</TextLink>
            ) : undefined
          }
        />
      ) : null}
      {outsider ? (
        <AlertItem
          variant="info"
          type="floating"
          title={actingForTexts(row).readOnly}
          body={translate(
            'You may act on it for them from its menu, but it is their work: you are asked first.',
          )}
        />
      ) : null}
    </ContributionDetails>
  );
};

/**
 * A contribution's actions in the row's 3-dots menu, as every table in the
 * portal has them. Off the slot's offering team (a call manager, staff, an
 * owner) each is confirmed first: it is done for that team, as the portal's
 * card asks before unlocking it (ContributionActLock).
 */
const ContributionActions = ({
  row,
  context,
}: {
  row: StepContribution;
  context: RowContext;
}) => {
  const { proposal, step, viewer, refetch } = context;
  const { confirm } = useModal();
  const { accept, decline, takeBack } = useContributionActions(
    proposal,
    row,
    refetch,
  );
  const { add, pick, takeBackOwn } = useAssessmentActions(
    proposal,
    row,
    refetch,
  );
  const title = contributionTitle(row);
  const outsider = actsAsOutsider(viewer, row);
  const fillable = isFillable(row, step);
  const asTeam = async (action: () => void) => {
    if (outsider) {
      try {
        const texts = actingForTexts(row);
        await confirm(texts.question, texts.whose, {
          positiveButton: translate('Act for them'),
        });
      } catch {
        return;
      }
    }
    action();
  };
  const canTakeBackOwn =
    fillable && row.is_additional && viewer?.uuid === row.contributor_uuid;
  if (
    !fillable &&
    !row.can_delegate &&
    !row.can_accept &&
    !row.can_pick &&
    !row.can_add_assessment
  ) {
    return null;
  }
  return (
    <ActionsDropdown row={row}>
      {row.can_pick ? (
        <MenuActionItem
          label={translate('Pick this assessment')}
          iconNode={<SealCheckIcon weight="bold" />}
          action={() => pick.mutate()}
        />
      ) : null}
      {row.can_add_assessment ? (
        <MenuActionItem
          label={translate('Add your own assessment')}
          iconNode={<PlusIcon weight="bold" />}
          action={() => add.mutate()}
        />
      ) : null}
      {canTakeBackOwn ? (
        <MenuActionItem
          label={translate('Take back your assessment')}
          iconNode={<XIcon weight="bold" />}
          action={() => takeBackOwn.mutate()}
        />
      ) : null}
      {fillable ? (
        <MenuActionItem
          label={translate('Submit contribution')}
          iconNode={<PaperPlaneTiltIcon weight="bold" />}
          action={() =>
            asTeam(() =>
              ModalService.open(SubmitContributionDialog, {
                resolve: { proposal, step, contribution: row, title, refetch },
              }),
            )
          }
        />
      ) : null}
      {row.can_delegate ? (
        <MenuActionItem
          label={translate('Hand on')}
          iconNode={<ShareFatIcon weight="bold" />}
          action={() =>
            asTeam(() =>
              ModalService.open(DelegateContributionDialog, {
                resolve: {
                  proposal,
                  contribution: row,
                  title,
                  currentUserUuid: viewer?.uuid,
                  refetch,
                },
              }),
            )
          }
        />
      ) : null}
      {row.can_delegate && row.delegate_uuid ? (
        <MenuActionItem
          label={translate('Take back')}
          iconNode={<ArrowUUpLeftIcon weight="bold" />}
          action={() => asTeam(() => takeBack.mutate())}
        />
      ) : null}
      {row.can_accept ? (
        <>
          <MenuActionItem
            label={translate('Accept')}
            iconNode={<CheckIcon weight="bold" />}
            action={() => accept.mutate()}
          />
          <MenuActionItem
            label={translate('Decline')}
            iconNode={<XIcon weight="bold" />}
            iconColor="danger"
            className="text-danger"
            action={() => decline.mutate()}
          />
        </>
      ) : null}
    </ActionsDropdown>
  );
};

/** A step's contributions as the portal's proposal page lists them. */
export const ContributionsTable = ({
  rows,
  requestsByOffering,
  ...context
}: RowContext & {
  rows: StepContribution[];
  requestsByOffering: Map<string, ProviderRequestedResource[]>;
}) => (
  <StepContributionsTable
    contributions={rows}
    step={context.step}
    renderDetails={(row) => (
      <RowDetails
        row={row}
        step={context.step}
        requested={
          row.requested_offering_uuid
            ? requestsByOffering.get(row.requested_offering_uuid)
            : undefined
        }
        formHref={context.formHref}
        fillable={isFillable(row, context.step)}
        outsider={
          actsAsOutsider(context.viewer, row) &&
          (isFillable(row, context.step) || row.can_delegate)
        }
      />
    )}
    renderActions={(row) => <ContributionActions row={row} context={context} />}
  />
);
