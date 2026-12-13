import {
  OfferingReleaseStatusEnum,
  ReleaseStabilityEnum,
} from 'waldur-js-client';

import { Badge } from 'waldur-ui';

import {
  getStabilityLabel,
  getStabilityVariant,
  getStatusLabel,
} from './utils';

export const ReleaseStabilityBadge = ({
  stability,
}: {
  stability: ReleaseStabilityEnum;
}) => (
  <Badge variant={getStabilityVariant(stability)} size="sm" shape="pill">
    {getStabilityLabel(stability)}
  </Badge>
);

export const ReleaseStatusBadge = ({
  status,
}: {
  status?: OfferingReleaseStatusEnum;
}) => (
  <Badge
    variant={status === 'deprecated' ? 'warning' : 'success'}
    size="sm"
    shape="pill"
  >
    {getStatusLabel(status ?? 'available')}
  </Badge>
);
