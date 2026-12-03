import { UIView, useCurrentStateAndParams } from '@uirouter/react';
import classNames from 'classnames';
import { FC, useEffect, useMemo } from 'react';
import { InfosystemEnvironment } from 'waldur-js-client';

import { IBreadcrumbItem, TabNav, useBreadcrumbs } from 'waldur-ui';

import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { getErrorStatus, goToNotFound } from '@/error/utils';
import { translate } from '@/i18n';
import { usePresetBreadcrumbItems } from '@/navigation/header/breadcrumb/utils';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';
import { LayoutSlot } from '@/navigation/slots';
import { useTitle } from '@/navigation/title';
import { useCustomer } from '@/workspace/hooks';

import {
  EnvironmentBreadcrumbPopover,
  InfosystemBreadcrumbPopover,
} from '../breadcrumbs';
import { ScenarioProvider } from '../estimate/ScenarioContext';
import { useCanManageInfosystems } from '../hooks';

import { InfosystemProfile } from './InfosystemProfile';
import { useCurrentInfosystem } from './useCurrentInfosystem';

/** The state the Edit view is: every other page of the workspace is View. */
export const INFOSYSTEM_EDIT_STATE = 'infosystem.manage';

const InfosystemHero: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) => {
  const { state } = useCurrentStateAndParams();
  // Only a role on the organization changes an infosystem: a project member
  // reads it, and gets no Edit view, as a project's reader gets none.
  const canManage = useCanManageInfosystems(
    infosystem.customer,
    infosystem.uuid,
  );
  const params = { infosystem_uuid: infosystem.uuid };
  return (
    <div className={classNames(PAGE_CONTAINER_CLASSNAME, 'my-5')}>
      {canManage && (
        <TabNav
          aria-label={translate('Infosystem views')}
          activeKey={
            state.name === INFOSYSTEM_EDIT_STATE
              ? INFOSYSTEM_EDIT_STATE
              : 'infosystem.dashboard'
          }
          listClassName="mb-3"
          items={[
            {
              key: 'infosystem.dashboard',
              title: translate('View'),
              link: <Link state="infosystem.dashboard" params={params} />,
              className: 'text-center min-w-15',
            },
            {
              key: INFOSYSTEM_EDIT_STATE,
              title: translate('Edit'),
              link: <Link state={INFOSYSTEM_EDIT_STATE} params={params} />,
              className: 'text-center min-w-15',
            },
          ]}
        />
      )}
      <InfosystemProfile infosystem={infosystem} />
    </div>
  );
};

const InfosystemWorkspace = ({ infosystem, ...props }) => {
  const customer = useCustomer();
  const { state } = useCurrentStateAndParams();
  // A full-page flow under the workspace (the plan wizard) has neither the
  // header nor the tabs, and names itself in the trail instead.
  const fullPage = Boolean(state.data?.skipHero);
  const pageCrumb = fullPage ? state.data?.breadcrumb?.() : undefined;
  const { getOrganizationsBreadcrumbItem, getOrganizationBreadcrumbItem } =
    usePresetBreadcrumbItems();

  useTitle(`${infosystem.infosystem_name} – ${infosystem.name}`, '', 'browser');

  const breadcrumbItems = useMemo<IBreadcrumbItem[]>(() => {
    // Without the organization read, its crumbs stay text.
    const unread = customer
      ? {}
      : { to: undefined, params: undefined, onClick: undefined };
    return [
      getOrganizationsBreadcrumbItem(unread),
      getOrganizationBreadcrumbItem(
        { uuid: infosystem.customer, name: infosystem.customer_name },
        unread,
      ),
      {
        key: 'organization-infosystems',
        text: translate('Infosystems'),
        ...(customer
          ? {
              to: 'organization-infosystems',
              params: { uuid: infosystem.customer },
            }
          : {}),
      },
      {
        key: 'infosystem-system',
        text: infosystem.infosystem_name,
        truncate: true,
        to: 'infosystem-system.dashboard',
        params: { uuid: infosystem.infosystem },
        dropdown: (close) => (
          <InfosystemBreadcrumbPopover
            customerUuid={infosystem.customer}
            currentUuid={infosystem.infosystem}
            close={close}
          />
        ),
      },
      {
        key: 'infosystem',
        text: infosystem.name,
        truncate: true,
        dropdown: (close) => (
          <EnvironmentBreadcrumbPopover
            infosystemUuid={infosystem.infosystem}
            currentUuid={infosystem.uuid}
            close={close}
          />
        ),
        ...(pageCrumb
          ? {
              to: 'infosystem.dashboard',
              params: { infosystem_uuid: infosystem.uuid },
            }
          : { active: true }),
      },
      ...(pageCrumb
        ? [{ key: 'infosystem-page', text: pageCrumb, active: true }]
        : []),
    ];
  }, [infosystem, customer, pageCrumb]);
  useBreadcrumbs(breadcrumbItems);

  return (
    <>
      {!fullPage && (
        <LayoutSlot name="hero">
          <InfosystemHero infosystem={infosystem} />
        </LayoutSlot>
      )}
      {/* The scenario is shared by the Plan tab and its wizard. */}
      <ScenarioProvider key={infosystem.uuid} infosystemUuid={infosystem.uuid}>
        <UIView {...props} />
      </ScenarioProvider>
    </>
  );
};

/**
 * The workspace of one infosystem: its header, with the View and Edit split
 * for whoever manages it, and the tabs the layout draws from View's child
 * states (Dashboard, Components, Topology, Resilience, Plan).
 */
export const InfosystemContainer = (props) => {
  const {
    data: infosystem,
    refetch,
    isLoading,
    error,
  } = useCurrentInfosystem();
  useEffect(() => {
    if (getErrorStatus(error) === 404) {
      goToNotFound();
    }
  }, [error]);
  if (isLoading) {
    return <LoadingSpinner />;
  }
  if (!infosystem) {
    return error ? <LoadingErred loadData={refetch} /> : null;
  }
  return (
    // Last, so no prop UIView passes (a resolve of the same name) replaces it.
    <InfosystemWorkspace {...props} infosystem={infosystem} />
  );
};
