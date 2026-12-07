import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@uirouter/react';
import { useCallback } from 'react';
import { usersList, versionRetrieve } from 'waldur-js-client';

import {
  Avatar,
  Badge,
  BadgeVariant,
  Card,
  CardContent,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { useLoginLogoUrl } from '@/auth/useLoginLogoUrl';
import { parseSelectData } from '@/core/api';
import { ENV } from '@/core/config';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { SymbolsGroup } from '@/customer/dashboard/SymbolsGroup';
import { translate } from '@/i18n';
import { getRoleFilterOptions } from '@/user/support/utils';

interface AdministrationProfileProps {
  healthy?: boolean;
  supportOnly?: boolean;
}

export const AdministrationProfile = ({
  healthy,
  supportOnly,
}: AdministrationProfileProps) => {
  const router = useRouter();

  const image = useLoginLogoUrl();
  const website = ENV.plugins.WALDUR_CORE.HOMEPORT_URL;
  const email = ENV.plugins.WALDUR_CORE.SITE_EMAIL;
  const phone = ENV.plugins.WALDUR_CORE.SITE_PHONE;

  // Determine health display state
  const getHealthStatus = (): { label: string; variant: BadgeVariant } => {
    if (healthy === undefined) {
      // Health check is still loading
      return { label: translate('Checking...'), variant: 'warning' };
    }
    return healthy
      ? { label: translate('Healthy'), variant: 'success' }
      : { label: translate('Error'), variant: 'danger' };
  };

  const healthStatus = getHealthStatus();

  const { data: version } = useQuery({
    queryKey: ['version'],
    queryFn: () => versionRetrieve().then((r) => r.data),
    staleTime: Infinity,
  });

  const { data: value, isLoading: loading } = useQuery({
    queryKey: ['AdministrationProfile'],

    queryFn: () => {
      const promises = [
        !supportOnly &&
          usersList({ query: { page: 1, page_size: 10, is_staff: true } }).then(
            parseSelectData,
          ),
        usersList({ query: { page: 1, page_size: 10, is_support: true } }).then(
          parseSelectData,
        ),
      ];

      return Promise.all(promises);
    },
  });

  const [staff, supports] = value || [
    { options: [], totalItems: 0 },
    { options: [], totalItems: 0 },
  ];

  const goToUsers = useCallback(
    (isStaff = false, isSupport = false) => {
      const filter = {};
      const role = [];
      if (isStaff)
        role.push(
          getRoleFilterOptions().find((option) => option.value === 'is_staff'),
        );
      if (isSupport)
        role.push(
          getRoleFilterOptions().find(
            (option) => option.value === 'is_support',
          ),
        );
      if (role.length > 0)
        Object.assign(filter, { role: JSON.stringify(role) });
      router.stateService.go('support-users', filter);
    },
    [router],
  );

  return (
    <Card bordered className="mb-4">
      <CardContent className="flex gap-4">
        <Avatar
          src={image}
          name={ENV.plugins.WALDUR_CORE.SITE_NAME}
          size={48}
          isContain
          bordered
          className="flex-none"
        />
        <div className="flex-1 min-w-0 wrap-anywhere">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mb-0 text-lg font-semibold">
              {ENV.plugins.WALDUR_CORE.SITE_NAME}
            </h2>
            <Badge variant="neutral" size="sm">
              {translate('Operator')}
            </Badge>
            <Badge variant={healthStatus.variant} size="sm" hasBullet>
              {healthStatus.label}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-x-5 text-xs text-tertiary">
            {!supportOnly && website && <span>{website}</span>}
            {supportOnly && email && <span>{email}</span>}
            {supportOnly && phone && <span>{phone}</span>}
          </div>
          <PropertyList
            variant="summary"
            termWidth="auto"
            className="mt-2 flex flex-wrap items-center gap-x-8"
          >
            <PropertyItem
              label={translate('Version')}
              value={version?.version}
              className="basis-full min-w-0"
            />
            {loading ? (
              <LoadingSpinner />
            ) : (
              <>
                {!supportOnly && staff.options.length ? (
                  <PropertyItem
                    label={translate('Staff')}
                    value={
                      <SymbolsGroup
                        items={staff.options}
                        max={10}
                        length={staff.totalItems}
                        size={24}
                        space="xs"
                        onClick={() => goToUsers(true)}
                      />
                    }
                    className="items-center"
                  />
                ) : null}
                {supports.options.length ? (
                  <PropertyItem
                    label={translate('Support')}
                    value={
                      <SymbolsGroup
                        items={supports.options}
                        max={10}
                        length={supports.totalItems}
                        size={24}
                        space="xs"
                        onClick={() => goToUsers(false, true)}
                      />
                    }
                    className="items-center"
                  />
                ) : null}
              </>
            )}
          </PropertyList>
        </div>
      </CardContent>
    </Card>
  );
};
