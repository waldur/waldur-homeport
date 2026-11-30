import { FC } from 'react';

import { BadgeVariant, createStatusBadge } from 'waldur-ui';

import { translate } from '@/i18n';

export const ROOM_STATE_VARIANT: Record<string, BadgeVariant> = {
  creating: 'blue',
  active: 'success',
  disabling: 'warning',
  archived: 'neutral',
  error: 'danger',
};

/** Backend enum → translated label. Also used by the Chat tab, which renders
 *  these states through StateIndicator for its in-progress pulse. */
export const stateLabel = (state: string) => {
  switch (state) {
    case 'creating':
      return translate('Creating');
    case 'active':
      return translate('Active');
    case 'disabling':
      return translate('Disabling');
    case 'archived':
      return translate('Archived');
    case 'error':
      return translate('Error');
    default:
      return state;
  }
};

const RoomStateBadge = createStatusBadge(() =>
  Object.fromEntries(
    Object.entries(ROOM_STATE_VARIANT).map(([state, variant]) => [
      state,
      { variant, label: stateLabel(state) },
    ]),
  ),
);

interface MatrixRoomStateBadgeProps {
  state: string;
  errorMessage?: string;
}

export const MatrixRoomStateBadge: FC<MatrixRoomStateBadgeProps> = ({
  state,
  errorMessage,
}) => (
  <RoomStateBadge
    status={state}
    shape="pill"
    tone="outline"
    tooltip={state === 'error' ? errorMessage : undefined}
  />
);
