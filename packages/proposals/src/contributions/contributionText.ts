import { translate } from 'waldur-i18n-runtime';
import { StepContribution } from 'waldur-js-client';

/** The card's title: the offering a per-offering slot assesses, else its person. */
export const contributionTitle = (contribution: StepContribution): string =>
  (contribution.is_per_offering
    ? contribution.offering_name
    : contribution.contributor_full_name) || translate('Contribution');

/** Who holds a handed-on contribution, as its contributor reads it. */
export const delegationLine = (
  contribution: StepContribution,
): string | null => {
  if (!contribution.delegate_full_name) return null;
  if (contribution.can_accept) {
    return translate('Handed to you; accept it to fill it in.');
  }
  return contribution.status === 'pending'
    ? translate('Handed to {name}, awaiting their answer', {
        name: contribution.delegate_full_name,
      })
    : translate('Handed to {name}', {
        name: contribution.delegate_full_name,
      });
};
