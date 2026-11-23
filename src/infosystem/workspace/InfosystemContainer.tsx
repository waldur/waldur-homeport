import { UIView, useCurrentStateAndParams, useRouter } from '@uirouter/react';
import classNames from 'classnames';
import { FC, useCallback, useEffect, useMemo } from 'react';
import { Infosystem } from 'waldur-js-client';

import { IBreadcrumbItem, useBreadcrumbs } from 'waldur-ui';

import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { getErrorStatus, goToNotFound } from '@/error/utils';
import { translate } from '@/i18n';
import { usePresetBreadcrumbItems } from '@/navigation/header/breadcrumb/utils';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';
import { LayoutSlot } from '@/navigation/slots';
import { useTitle } from '@/navigation/title';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { useCustomer } from '@/workspace/hooks';

import { ScenarioProvider } from '../estimate/ScenarioContext';
import {
  InfosystemStateBadge,
  useInfosystemActions,
} from '../InfosystemsTable';

import { useCurrentInfosystem } from './useCurrentInfosystem';

const InfosystemHero: FC<{ infosystem: Infosystem; refetch(): void }> = ({
  infosystem,
  refetch,
}) => {
  const router = useRouter();
  const actions = useInfosystemActions(infosystem.customer);
  const backToList = useCallback(
    () => router.stateService.go('infosystems'),
    [router],
  );
  return (
    <div className={classNames(PAGE_CONTAINER_CLASSNAME, 'my-5')}>
      <div className="flex justify-between items-start gap-3">
        <div>
          <h3 className="mb-1 flex items-center gap-2 flex-wrap">
            <span>{infosystem.name}</span>
            <InfosystemStateBadge state={infosystem.state} />
          </h3>
          <div className="text-sm text-tertiary flex flex-wrap gap-x-1.5">
            <Link
              state="organization-infosystems"
              params={{ uuid: infosystem.customer }}
              label={infosystem.customer_name}
            />
            {infosystem.project && (
              <>
                <span aria-hidden>›</span>
                <Link
                  state="project.dashboard"
                  params={{ uuid: infosystem.project }}
                  label={infosystem.project_name}
                />
              </>
            )}
            {infosystem.external_ref && (
              <span>
                {'· '}
                {translate('External reference: {ref}', {
                  ref: infosystem.external_ref,
                })}
              </span>
            )}
          </div>
          {infosystem.description && (
            <p className="text-sm mt-2 mb-0">{infosystem.description}</p>
          )}
        </div>
        {actions.length > 0 && (
          <ActionsDropdown
            row={infosystem}
            refetch={refetch}
            data={{ onDeleted: backToList }}
            actions={actions}
          />
        )}
      </div>
    </div>
  );
};

const InfosystemWorkspace = ({ infosystem, refetch, ...props }) => {
  const customer = useCustomer();
  const { state } = useCurrentStateAndParams();
  // A full-page flow under the workspace (the plan wizard) has neither the
  // header nor the tabs, and names itself in the trail instead.
  const fullPage = Boolean(state.data?.skipHero);
  const pageCrumb = fullPage ? state.data?.breadcrumb?.() : undefined;
  const { getOrganizationsBreadcrumbItem, getOrganizationBreadcrumbItem } =
    usePresetBreadcrumbItems();

  useTitle(infosystem.name, '', 'browser');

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
        key: 'infosystem',
        text: infosystem.name,
        truncate: true,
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
          <InfosystemHero infosystem={infosystem} refetch={refetch} />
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
 * The workspace of one infosystem: its header, and the tabs the layout draws
 * from the child states (Dashboard, Components, Resilience, Plan, Manage).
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
    <InfosystemWorkspace {...props} infosystem={infosystem} refetch={refetch} />
  );
};
