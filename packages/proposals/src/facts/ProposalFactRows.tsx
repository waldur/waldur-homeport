import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal, ProposalFieldLabels } from 'waldur-js-client';
import { formatDateValue, PropertyItem } from 'waldur-ui';

import { formatScienceFields } from '../applicationForm/scienceFields';
import { getFieldLabel } from '../configuration/proposalFieldCopy';

import { EndingField } from './EndingField';
import { formatProjectDuration, ProjectDuration } from './projectDuration';
import { isOpenEnded } from './roundCutoff';

/**
 * The facts about a proposal, one `PropertyList` row each, so that a fact has
 * the same label and format wherever it is shown. A page picks the rows it
 * needs. An empty one is left out of a summary list.
 */

/** `name` replaces the plain name, with a link to the call for example. */
export const CallNameRow = ({ name }: { name?: ReactNode }) => (
  <PropertyItem label={translate('Call name')} value={name} />
);

export const RoundDeadlineRow = ({
  round,
  hasFixedDuration,
  callVocabulary = true,
}: {
  round?: { cutoff_time?: string | null } | null;
  /** Marks that the call fixes how long the project runs. */
  hasFixedDuration?: boolean;
  /** Whether the deployment names calls and rounds to its users. */
  callVocabulary?: boolean;
}) => (
  <PropertyItem
    label={
      callVocabulary
        ? translate('Round deadline')
        : translate('Submission closes')
    }
    value={
      <EndingField
        endDate={round?.cutoff_time}
        openEnded={isOpenEnded(round)}
        hasFixedDuration={hasFixedDuration}
        dateFirst
      />
    }
  />
);

export const RoundReferenceRow = ({ name }: { name?: ReactNode }) => (
  <PropertyItem
    label={translate('Round reference')}
    value={name}
    hideIfEmpty={false}
  />
);

/**
 * Why the figure is what it is — said only when the applicant's own choices
 * set it. A fixed duration needs no explanation here: the call page states
 * the policy, and the period selector only offers lengths that fit inside it.
 */
const projectDurationHint = (
  duration: ProjectDuration,
  chosen: boolean,
  callVocabulary: boolean,
): string => {
  if (!duration || !('months' in duration)) {
    return '';
  }
  if (chosen) {
    return translate("Chosen from the call's options.");
  }
  return callVocabulary
    ? translate('Set by the longest subscription requested.')
    : translate(
        'Your access lasts as long as the longest subscription requested.',
      );
};

export const ProjectDurationRow = ({
  duration,
  chosen = false,
  callVocabulary = true,
}: {
  duration: ProjectDuration;
  /** The length was chosen from the call's list rather than derived. */
  chosen?: boolean;
  callVocabulary?: boolean;
}) => {
  if (!duration) {
    return null;
  }
  const hint = projectDurationHint(duration, chosen, callVocabulary);
  return (
    <PropertyItem
      label={translate('Project duration')}
      value={
        <>
          {formatProjectDuration(duration)}
          {hint && (
            <span className="text-quaternary ms-1.5 text-xs">{hint}</span>
          )}
        </>
      }
    />
  );
};

/** Left out where the call conceals the applicant from the reader. */
export const CreatedByRow = ({
  proposal,
}: {
  proposal: Pick<Proposal, 'created_by_name'>;
}) =>
  proposal.created_by_name ? (
    <PropertyItem
      label={translate('Created by')}
      value={proposal.created_by_name}
    />
  ) : null;

export const SubmittedRow = ({
  proposal,
}: {
  proposal: Pick<Proposal, 'submitted_at'>;
}) => (
  <PropertyItem
    label={translate('Submitted')}
    value={formatDateValue(proposal.submitted_at)}
  />
);

export const ScienceFieldsRow = ({
  proposal,
  labels,
}: {
  proposal: Pick<Proposal, 'science_fields'>;
  /** The call's own labels, see useCallFieldLabels. */
  labels?: ProposalFieldLabels | null;
}) => (
  <PropertyItem
    label={getFieldLabel('science_fields', labels)}
    value={formatScienceFields(proposal.science_fields)}
    tooltip={translate(
      'Research fields of the project, each with its share. The largest share decides the panel.',
    )}
  />
);
