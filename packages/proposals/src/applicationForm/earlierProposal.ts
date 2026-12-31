import { formatDate, translate } from 'waldur-i18n-runtime';
import { ResubmittedProposal } from 'waldur-js-client';

/** An earlier proposal as its applicant tells it from their others. */
export const earlierProposalLabel = (earlier: ResubmittedProposal): string => {
  const where = [earlier.call_name, earlier.round_name]
    .filter(Boolean)
    .join(', ');
  return earlier.submitted_at
    ? translate('{name} ({where}, submitted {date})', {
        name: earlier.name,
        where,
        date: formatDate(earlier.submitted_at),
      })
    : translate('{name} ({where})', { name: earlier.name, where });
};
