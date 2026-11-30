import { BadgeVariant, StatusBadge } from 'waldur-ui';

import { renderFieldOrDash } from '@/table/utils';

const STATUS_COLORS: Record<string, BadgeVariant> = {
  Open: 'primary',
  'Waiting for support': 'warning',
  Closed: 'danger',
  Resolved: 'neutral',
  // Terminal like Closed. This is the spelling Waldur seeds and the one its
  // status-type label uses; a status an operator named something else falls
  // through to the neutral badge below, as any custom name does.
  Canceled: 'danger',
};

// The statuses are operator-named and shown as they are, untranslated.
const STATUS_MAP = Object.fromEntries(
  Object.entries(STATUS_COLORS).map(([status, variant]) => [
    status,
    { variant, label: status },
  ]),
);

export const IssueStatus = ({ status }) => {
  if (!status) {
    return <>{renderFieldOrDash(status)}</>;
  }
  return (
    <StatusBadge
      status={status}
      map={STATUS_MAP}
      size="sm"
      shape="pill"
      tone="outline"
      className="shrink-0"
    />
  );
};
