import {
  type Icon,
  ArrowsLeftRightIcon,
  CheckCircleIcon,
  EyeIcon,
  XCircleIcon,
  CalendarPlusIcon,
  ArchiveIcon,
  TrashIcon,
  GearIcon,
  WrenchIcon,
  WarningIcon,
  EnvelopeIcon,
  ChartBarIcon,
} from '@phosphor-icons/react';
import type { CorrectiveActionCategoryEnum } from 'waldur-js-client';

import { translate } from '@/i18n';

import { ExpiringResourceMessage } from './ExpiringResourceMessage';
import { OrderPendingApprovalMessage } from './OrderPendingApprovalMessage';
import { UserPendingActionType } from './types';

export const getActionTypeLabel = (actionType: string): string => {
  switch (actionType) {
    case UserPendingActionType.EXPIRING_RESOURCE:
      return translate('Resource expiring');
    case UserPendingActionType.PENDING_ORDER:
      return translate('Pending approval');
    default:
      return actionType
        ? actionType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        : translate('Action');
  }
};

export const ACTION_CATEGORY_CONFIG = {
  view: { icon: EyeIcon, variant: 'text-primary' },
  approve: { icon: CheckCircleIcon, variant: 'success' },
  reject: { icon: XCircleIcon, variant: 'danger' },
  extend: { icon: CalendarPlusIcon, variant: 'warning' },
  backup: { icon: ArchiveIcon, variant: 'text-secondary' },
  terminate: { icon: TrashIcon, variant: 'danger' },
  configure: { icon: GearIcon, variant: 'text-secondary' },
  repair: { icon: WrenchIcon, variant: 'warning' },
  contact: { icon: EnvelopeIcon, variant: 'text-secondary' },
  monitor: { icon: ChartBarIcon, variant: 'text-secondary' },
  migrate: { icon: ArrowsLeftRightIcon, variant: 'text-secondary' },
  escalate: { icon: WarningIcon, variant: 'warning' },
} as const satisfies Record<
  CorrectiveActionCategoryEnum,
  { icon: Icon; variant: string }
>;

export const PENDING_ACTION_COMPONENTS = {
  [UserPendingActionType.EXPIRING_RESOURCE]: ExpiringResourceMessage,
  [UserPendingActionType.PENDING_ORDER]: OrderPendingApprovalMessage,
};
