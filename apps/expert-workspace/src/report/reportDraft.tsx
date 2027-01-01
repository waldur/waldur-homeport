import { useQuery } from '@tanstack/react-query';
import { FormApi } from 'final-form';
import { USER_SESSION_PREFIX } from 'waldur-auth-core';
import {
  ChecklistStep,
  complianceFieldName,
  isKeptInTab,
  KeptInTab,
  stepChecklistQuery,
} from 'waldur-proposals';

const PREFIX = `${USER_SESSION_PREFIX}expert-workspace/report-draft:`;

/** Where a report's answers not saved yet are kept in the tab (`KeptInTab`),
 * per user and per report: the slot, or the step of the proposal for a report
 * with no slot yet. */
export const reportDraftKey = (
  userUuid: string | undefined,
  proposalUuid: string,
  callStepUuid: string,
  contributionUuid?: string,
) =>
  userUuid
    ? contributionUuid
      ? `${PREFIX}${userUuid}:${contributionUuid}`
      : `${PREFIX}${userUuid}:${proposalUuid}:${callStepUuid}`
    : undefined;

// The form keeps changed answers as it starts over (after a save): here they
// are what goes, files and all.
const discardAll = (form: FormApi) => {
  form.setConfig('keepDirtyOnReinitialize', false);
  form.reset();
  form.setConfig('keepDirtyOnReinitialize', true);
};

/**
 * Keeps the answers of an editable report form not saved yet. A report's slot
 * takes over those of the blank report it was (`blankKey`), made before a save
 * or a file made the slot.
 */
export const ReportDraft = ({
  draftKey,
  blankKey,
  proposalUuid,
  step,
  contributionUuid,
}: {
  draftKey: string;
  /** The blank report's key, for a report with its slot now. */
  blankKey?: string;
  proposalUuid: string;
  step: ChecklistStep;
  contributionUuid?: string;
}) => {
  // The form opens only once its questions are read: the same query.
  const query = stepChecklistQuery(proposalUuid, step, contributionUuid);
  const { data } = useQuery(query);
  return (
    <KeptInTab
      storageKey={draftKey}
      formerKey={blankKey}
      fields={(data?.questions ?? [])
        .filter(isKeptInTab)
        .map(complianceFieldName)}
      reads={[{ queryKey: query.queryKey, data }]}
      onDiscard={discardAll}
    />
  );
};
