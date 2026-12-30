import { useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  ProposalWorkflowStepInstance,
  ProviderRequestedResource,
  StepContribution,
} from 'waldur-js-client';
import {
  contributionAccess,
  ContributionDetails,
  ContributionRowActions,
  ContributionRowFooter,
  ContributionViewer,
  ProposalRef,
  StepContributionsTable,
} from 'waldur-proposals';
import { AlertItem, TextLink } from 'waldur-ui';

interface RowContext {
  proposal: ProposalRef;
  step: ProposalWorkflowStepInstance;
  viewer?: ContributionViewer | null;
  /** Where the step's form is filled in, on the portal's proposal page. */
  formHref?: string;
  refetch(): void;
}

/** A step's contributions as the portal's proposal page lists them. */
export const ContributionsTable = ({
  rows,
  requestsByOffering,
  proposal,
  step,
  viewer,
  formHref,
  refetch,
}: RowContext & {
  rows: StepContribution[];
  requestsByOffering: Map<string, ProviderRequestedResource[]>;
}) => {
  // The rows someone off their team unlocked, to act for it.
  const [unlockedRows, setUnlockedRows] = useState<Record<string, boolean>>({});
  return (
    <StepContributionsTable
      contributions={rows}
      step={step}
      renderDetails={(row) => {
        const unlocked = unlockedRows[row.uuid];
        const { fillable } = contributionAccess({
          step,
          contribution: row,
          viewer,
          unlocked,
        });
        const unanswered = row.unanswered_required_count ?? 0;
        return (
          <ContributionDetails
            step={step}
            contribution={row}
            requested={
              row.requested_offering_uuid
                ? requestsByOffering.get(row.requested_offering_uuid)
                : undefined
            }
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
                    <TextLink to={formHref}>
                      {translate('Fill in the form')}
                    </TextLink>
                  ) : undefined
                }
              />
            ) : null}
            <ContributionRowFooter
              proposal={proposal}
              step={step}
              contribution={row}
              viewer={viewer}
              unlocked={unlocked}
              onUnlockedChange={(next) =>
                setUnlockedRows((current) => ({ ...current, [row.uuid]: next }))
              }
              refetch={refetch}
            />
          </ContributionDetails>
        );
      }}
      renderActions={(row) => (
        <ContributionRowActions
          proposal={proposal}
          step={step}
          contribution={row}
          viewer={viewer}
          unlocked={unlockedRows[row.uuid]}
          refetch={refetch}
        />
      )}
    />
  );
};
