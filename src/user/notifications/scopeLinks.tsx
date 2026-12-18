import {
  BuildingsIcon,
  ChatTeardropTextIcon,
  ClipboardTextIcon,
  FileTextIcon,
  HeadsetIcon,
  ShoppingCartIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';
import { ReactNode } from 'react';

import { translate } from '@/i18n';

interface ScopeLink {
  state: string;
  params: Record<string, string>;
  label: string;
  icon: ReactNode;
}

/**
 * Where a notification's object opens. The backend sets `scope_type` only
 * when the user may see the object; any other type has no link. An invoice
 * opens under its organization, whose uuid the row does not carry.
 */
export const getScopeLink = ({
  scope_type,
  scope_uuid,
}: {
  scope_type: string | null;
  scope_uuid: string;
}): ScopeLink | null => {
  if (!scope_type || !scope_uuid) {
    return null;
  }
  switch (scope_type) {
    case 'marketplace.order':
      return {
        state: 'marketplace-orders.details',
        params: { order_uuid: scope_uuid },
        label: translate('Open order'),
        icon: <ShoppingCartIcon weight="bold" />,
      };
    case 'marketplace.resource':
      return {
        state: 'marketplace-resource-details',
        params: { resource_uuid: scope_uuid },
        label: translate('Open resource'),
        icon: <SquaresFourIcon weight="bold" />,
      };
    case 'structure.project':
      return {
        state: 'project.dashboard',
        params: { uuid: scope_uuid },
        label: translate('Open project'),
        icon: <ClipboardTextIcon weight="bold" />,
      };
    case 'structure.customer':
      return {
        state: 'organization.dashboard',
        params: { uuid: scope_uuid },
        label: translate('Open organization'),
        icon: <BuildingsIcon weight="bold" />,
      };
    case 'proposal.proposal':
      return {
        state: 'proposals.manage-proposal',
        params: { proposal_uuid: scope_uuid },
        label: translate('Open proposal'),
        icon: <FileTextIcon weight="bold" />,
      };
    case 'proposal.review':
      return {
        state: 'proposal-review',
        params: { review_uuid: scope_uuid },
        label: translate('Open review'),
        icon: <ChatTeardropTextIcon weight="bold" />,
      };
    case 'support.issue':
      return {
        state: 'support.detail',
        params: { issue_uuid: scope_uuid },
        label: translate('Open request'),
        icon: <HeadsetIcon weight="bold" />,
      };
    default:
      return null;
  }
};
