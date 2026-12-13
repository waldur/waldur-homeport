import { AccountsNeedingAttentionCard } from '@/marketplace/service-providers/offering-users/AccountsNeedingAttentionCard';
import { PermissionEnum } from '@/permissions/enums';
import { HelpdeskSetupCard } from '@/provider-helpdesk/common/HelpdeskSetupCard';
import { useUser } from '@/workspace/hooks';
import { checkServiceProviderPermission } from '@/workspace/selectors';

import { ProviderDashboardChart } from './ProviderDashboardChart';
import { ProviderWidgets } from './ProviderWidgets';

export const ProviderDashboard = ({ provider }) => {
  const user = useUser();
  if (!provider) {
    return null;
  }
  // A custom provider role may reach the workspace without revenue or
  // statistics rights; skip the cards whose requests Mastermind would refuse.
  const organization = { uuid: provider.customer_uuid };
  const canSeeRevenue = checkServiceProviderPermission(
    organization,
    user,
    PermissionEnum.GET_SERVICE_PROVIDER_REVENUE,
  );
  const canSeeStatistics = checkServiceProviderPermission(
    organization,
    user,
    PermissionEnum.GET_SERVICE_PROVIDER_STATISTICS,
  );
  return (
    <>
      <HelpdeskSetupCard />
      <AccountsNeedingAttentionCard
        providerUuid={provider.customer_uuid}
        state="marketplace-vendor-offering-users"
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-5">
        {canSeeRevenue && (
          <div>
            <ProviderDashboardChart provider={provider} />
          </div>
        )}
        {canSeeStatistics && (
          <div>
            <ProviderWidgets provider={provider} />
          </div>
        )}
      </div>
    </>
  );
};
