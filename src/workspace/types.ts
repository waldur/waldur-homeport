import {
  User,
  Project,
  Customer as SdkCustomer,
  CustomerCredit,
  Resource,
} from 'waldur-js-client';
export { User, Project, Payment } from 'waldur-js-client';

export interface Customer extends SdkCustomer {
  credit?: CustomerCredit;
  projects?: Project[];
  has_my_offerings?: boolean;
}

export interface WorkspaceState {
  user: User;
  impersonatorUser?: User;
  customer?: Customer;
  project?: Project;
  resource?: Resource;
}
