import { User, UserAction } from 'waldur-js-client';

export interface OwnProps {
  user: User;
}

export enum UserPendingActionType {
  EXPIRING_RESOURCE = 'expiring_resource',
  PENDING_ORDER = 'pending_order',
}

// Extended UserAction interface with new typed fields
export interface ExtendedUserAction extends Omit<UserAction, 'route_params'> {
  route_name?: string;
  route_params?: Record<string, any>;
  project_name?: string;
  project_uuid?: string;
  organization_name?: string;
  organization_uuid?: string;
  offering_name?: string;
  offering_uuid?: string;
  offering_type?: string;
  resource_name?: string;
  resource_uuid?: string;
  order_type?: string;
}
