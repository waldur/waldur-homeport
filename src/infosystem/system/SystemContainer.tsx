import { UIView, useCurrentStateAndParams } from '@uirouter/react';
import classNames from 'classnames';
import { FC, useEffect, useMemo } from 'react';
import { Infosystem } from 'waldur-js-client';

import { IBreadcrumbItem, TabNav, useBreadcrumbs } from 'waldur-ui';

import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { OrganizationLink } from '@/customer/list/OrganizationLink';
import { PublicDashboardHero } from '@/dashboard/hero/PublicDashboardHero';
import { getErrorStatus, goToNotFound } from '@/error/utils';
import { translate } from '@/i18n';
import { usePresetBreadcrumbItems } from '@/navigation/header/breadcrumb/utils';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';
import { LayoutSlot } from '@/navigation/slots';
import { useTitle } from '@/navigation/title';
import { getItemAbbreviation } from '@/navigation/workspace/context-selector/utils';

import { InfosystemBreadcrumbPopover } from '../breadcrumbs';
import { EnvironmentKindBadge, useSystem } from '../environments';
import { useCanManageInfosystems } from '../hooks';

/** The state the Edit view is: every other page of the system is View. */
export const SYSTEM_EDIT_STATE = 'infosystem-system.manage';

/** The infosystem's card, drawn as an environment's is. */
const SystemProfile: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const abbreviation = useMemo(
    () => getItemAbbreviation(infosystem),
    [infosystem],
  );
  const details = [
    infosystem.external_ref &&
      translate('External reference: {ref}', { ref: infosystem.external_ref }),
    infosystem.template_name &&
      translate('Started from template: {template}', {
        template: infosystem.template_name,
      }),
  ].filter(Boolean);
  return (
    <PublicDashboardHero
      hideQuickSection
      logoAlt={abbreviation}
      logoCircle
      cardBordered
      title={
        <div>
          <h3 className="mb-1 flex items-center flex-wrap gap-1.5">
            <span>{infosystem.name}</span>
            {(infosystem.environments || []).map((environment) => (
              <Link
                key={environment.uuid}
                state="infosystem.dashboard"
                params={{ infosystem_uuid: environment.uuid }}
                aria-label={environment.name}
              >
                <EnvironmentKindBadge kind={environment.kind} />
              </Link>
            ))}
          </h3>
          <div className="text-sm text-tertiary">
            <OrganizationLink uuid={infosystem.customer}>
              {infosystem.customer_name}
            </OrganizationLink>
          </div>
        </div>
      }
    >
      {(details.length > 0 || infosystem.description) && (
        <div className="flex flex-col gap-1 text-sm">
          {details.map((line) => (
            <span key={line} className="text-tertiary">
              {line}
            </span>
          ))}
          {infosystem.description && (
            <p className="mb-0">{infosystem.description}</p>
          )}
        </div>
      )}
    </PublicDashboardHero>
  );
};

const SystemHero: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const { state } = useCurrentStateAndParams();
  const canManage = useCanManageInfosystems(infosystem.customer);
  const params = { uuid: infosystem.uuid };
  return (
    <div className={classNames(PAGE_CONTAINER_CLASSNAME, 'my-5')}>
      {canManage && (
        <TabNav
          aria-label={translate('Infosystem views')}
          activeKey={
            state.name === SYSTEM_EDIT_STATE
              ? SYSTEM_EDIT_STATE
              : 'infosystem-system.dashboard'
          }
          listClassName="mb-3"
          items={[
            {
              key: 'infosystem-system.dashboard',
              title: translate('View'),
              link: (
                <Link state="infosystem-system.dashboard" params={params} />
              ),
              className: 'text-center min-w-15',
            },
            {
              key: SYSTEM_EDIT_STATE,
              title: translate('Edit'),
              link: <Link state={SYSTEM_EDIT_STATE} params={params} />,
              className: 'text-center min-w-15',
            },
          ]}
        />
      )}
      <SystemProfile infosystem={infosystem} />
    </div>
  );
};

const SystemWorkspace = ({ infosystem, ...props }) => {
  const { getOrganizationsBreadcrumbItem, getOrganizationBreadcrumbItem } =
    usePresetBreadcrumbItems();
  useTitle(infosystem.name, '', 'browser');
  const breadcrumbItems = useMemo<IBreadcrumbItem[]>(
    () => [
      getOrganizationsBreadcrumbItem(),
      getOrganizationBreadcrumbItem({
        uuid: infosystem.customer,
        name: infosystem.customer_name,
      }),
      {
        key: 'organization-infosystems',
        text: translate('Infosystems'),
        to: 'organization-infosystems',
        params: { uuid: infosystem.customer },
      },
      {
        key: 'infosystem-system',
        text: infosystem.name,
        active: true,
        truncate: true,
        dropdown: (close) => (
          <InfosystemBreadcrumbPopover
            customerUuid={infosystem.customer}
            currentUuid={infosystem.uuid}
            close={close}
          />
        ),
      },
    ],
    [infosystem],
  );
  useBreadcrumbs(breadcrumbItems);
  return (
    <>
      <LayoutSlot name="hero">
        <SystemHero infosystem={infosystem} />
      </LayoutSlot>
      <UIView {...props} />
    </>
  );
};

/** The current infosystem, the parent of the environments. */
export const useCurrentSystem = () => {
  const { params } = useCurrentStateAndParams();
  return useSystem(params.uuid);
};

/**
 * An infosystem as it is registered: its header, with the View and Edit
 * split for whoever manages it, and the tabs the layout draws from View's
 * child states (Dashboard, Environments).
 */
export const SystemContainer = (props) => {
  const { data, isLoading, error, refetch } = useCurrentSystem();
  useEffect(() => {
    if (getErrorStatus(error) === 404) {
      goToNotFound();
    }
  }, [error]);
  if (isLoading) {
    return <LoadingSpinner />;
  }
  if (!data) {
    return error ? <LoadingErred loadData={refetch} /> : null;
  }
  // Last, so no prop UIView passes replaces it.
  return <SystemWorkspace {...props} infosystem={data} />;
};
