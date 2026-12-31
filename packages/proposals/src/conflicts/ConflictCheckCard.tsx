import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { ConflictCheck, ConflictCheckApplicant } from 'waldur-js-client';
import {
  formatListValue,
  formatProp,
  formatTextValue,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { useCallFieldLabels } from '../configuration/callFieldLabels';
import { getFieldLabel } from '../configuration/proposalFieldCopy';

/**
 * An applicant's affiliations as plain words, whichever shape the identity
 * provider gave them in: a list of strings, or a mapping whose values are
 * strings or lists of them.
 */
export const formatAffiliations = (
  affiliations: ConflictCheckApplicant['affiliations'] | unknown[],
): string[] => {
  if (!affiliations) return [];
  const values = Array.isArray(affiliations)
    ? affiliations
    : Object.values(affiliations);
  return values
    .flat()
    .filter(
      (value): value is string | number =>
        typeof value === 'string' || typeof value === 'number',
    )
    .map(String)
    .filter((value) => value.trim());
};

/**
 * One applicant as the call shows them to its evaluators: the name, the
 * organization and the affiliations, as far as each is shown.
 */
export const describeConflictApplicant = (
  applicant: ConflictCheckApplicant,
): string => {
  const parts = [applicant.full_name, applicant.organization].filter(Boolean);
  const affiliations = formatAffiliations(applicant.affiliations);
  if (affiliations.length) {
    parts.push(affiliations.join(', '));
  }
  return parts.length ? parts.join(' — ') : translate('Applicant not shown');
};

/** The summary as written, its line breaks kept. */
const formatSummary = (summary: string) =>
  summary?.trim()
    ? formatProp(
        <span className="whitespace-pre-wrap">{summary}</span>,
        summary,
      )
    : null;

/**
 * What an evaluator reads before the proposal opens to them, to decide
 * whether they have a conflict of interest with it: the proposal's title and
 * summary, its applicants as far as the call shows them, and the resources
 * it asks for.
 */
export const ConflictCheckCard: FC<{
  check: ConflictCheck;
  /** The call the proposal is to, for what it calls the summary. */
  callUuid?: string;
}> = ({ check, callUuid }) => {
  const labels = useCallFieldLabels(callUuid);
  return (
    <div data-testid="conflict-check">
      <p className="text-quaternary mb-2">
        {translate(
          'Check the proposal for any conflict of interest before it opens to you.',
        )}
      </p>
      <PropertyList variant="summary">
        <PropertyItem
          label={translate('Proposal')}
          value={formatTextValue(check.proposal_name)}
        />
        <PropertyItem
          label={getFieldLabel('project_summary', labels)}
          value={formatSummary(check.project_summary)}
        />
        <PropertyItem
          label={translate('Applicants')}
          value={formatListValue(
            check.applicants.map(describeConflictApplicant),
            {
              display: 'stack',
            },
          )}
          hideIfEmpty={false}
        />
        <PropertyItem
          label={translate('Requested resources')}
          value={formatListValue(check.requested_offerings, {
            display: 'stack',
          })}
        />
      </PropertyList>
    </div>
  );
};
