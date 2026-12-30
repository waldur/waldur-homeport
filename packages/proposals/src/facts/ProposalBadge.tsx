import { translate } from 'waldur-i18n-runtime';
import { ProposalStates } from 'waldur-js-client';
import { Badge, BadgeVariant } from 'waldur-ui';

export const getProposalStateOptions = (): {
  value: ProposalStates;
  label: string;
}[] => [
  { label: translate('Draft'), value: 'draft' },
  { label: translate('Submitted'), value: 'submitted' },
  { label: translate('In review'), value: 'in_review' },
  { label: translate('Accepted'), value: 'accepted' },
  { label: translate('Rejected'), value: 'rejected' },
  { label: translate('Canceled'), value: 'canceled' },
];

export const formatProposalState = (value: ProposalStates): string =>
  getProposalStateOptions().find((option) => option.value === value)?.label ||
  value;

const stateColorMapping: Record<ProposalStates, BadgeVariant> = {
  draft: 'neutral',
  submitted: 'warning',
  in_review: 'warning',
  accepted: 'primary',
  rejected: 'danger',
  canceled: 'danger',
};

/** A proposal's state, the same in every list and page that names it. */
export const ProposalBadge = ({ state }: { state?: ProposalStates | null }) =>
  state ? (
    <Badge
      variant={stateColorMapping[state] || 'neutral'}
      shape="pill"
      tone="outline"
    >
      {formatProposalState(state)}
    </Badge>
  ) : null;
