import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { OfferingConfiguration } from '@/marketplace/common/types';

import { TENANT_TYPE } from './constants';

const OpenStackCredentialsSection = lazyComponent(() =>
  import('./OpenStackCredentialsSection').then((module) => ({
    default: module.OpenStackCredentialsSection,
  })),
);
const OpenStackTenantDetails = lazyComponent(() =>
  import('./OpenStackTenantDetails').then((module) => ({
    default: module.OpenStackTenantDetails,
  })),
);

const OpenStackProvisioningConfigSection = lazyComponent(() =>
  import('./OpenStackProvisioningConfigSection').then((module) => ({
    default: module.OpenStackProvisioningConfigSection,
  })),
);
const OpenstackTenantOrderForm = lazyComponent(() =>
  import('./deploy/OpenstackTenantOrderForm').then((module) => ({
    default: module.OpenstackTenantOrderForm,
  })),
);

export const OpenStackTenantOffering: OfferingConfiguration = {
  type: TENANT_TYPE,
  get label() {
    return translate('OpenStack tenant');
  },
  credentialsSection: OpenStackCredentialsSection,
  orderFormComponent: OpenstackTenantOrderForm,
  detailsComponent: OpenStackTenantDetails,
  provisioningConfigSection: OpenStackProvisioningConfigSection,
};
