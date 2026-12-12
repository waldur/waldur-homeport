import { FC } from 'react';
import { ConflictCheck, ConflictCheckApplicant } from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';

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
const describeApplicant = (applicant: ConflictCheckApplicant): string => {
  const parts = [applicant.full_name, applicant.organization].filter(Boolean);
  const affiliations = formatAffiliations(applicant.affiliations);
  if (affiliations.length) {
    parts.push(affiliations.join(', '));
  }
  return parts.length ? parts.join(' — ') : translate('Applicant not shown');
};

/**
 * What an evaluator reads before the proposal opens to them, to decide
 * whether they have a conflict of interest with it: the proposal's title and
 * summary, its applicants as far as the call shows them, and the resources
 * it asks for.
 */
export const ConflictCheckCard: FC<{ check: ConflictCheck }> = ({ check }) => (
  <div data-testid="conflict-check">
    <p className="text-quaternary mb-2">
      {translate(
        'Check the proposal for any conflict of interest before it opens to you.',
      )}
    </p>
    <PropertyList variant="summary">
      <PropertyItem
        label={translate('Proposal')}
        value={propVal.text(check.proposal_name)}
      />
      <PropertyItem
        label={translate('Summary')}
        value={propVal.richText(check.project_summary, { format: 'plain' })}
      />
      <PropertyItem
        label={translate('Applicants')}
        value={propVal.list(check.applicants.map(describeApplicant), {
          display: 'stack',
        })}
        hideIfEmpty={false}
      />
      <PropertyItem
        label={translate('Requested resources')}
        value={propVal.list(check.requested_offerings, { display: 'stack' })}
      />
    </PropertyList>
  </div>
);
