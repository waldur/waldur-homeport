import { useQuery } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { getDateLocale, translate } from 'waldur-i18n-runtime';
import { customersRetrieve, Project } from 'waldur-js-client';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { useModal } from 'waldur-ui';

import { canCreateProject, useProjectCreateGrants } from './canCreateProject';
import { coreSetting, ProjectCustomer } from './config';
import { ProjectCreateDialog } from './ProjectCreateDialog';

/** An amount in `currency`, as the credit field shows it. */
const moneyFormatter = (currency?: string) => (amount: number | string) => {
  const value = Number(amount);
  try {
    return new Intl.NumberFormat(getDateLocale(), {
      style: 'currency',
      currency: currency || 'EUR',
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
};

/**
 * "Add project" for an app outside the portal: whether the user may create
 * a project in `customer`, and opening the wizard for it with the
 * deployment's configuration. False until the user's roles, the
 * configuration and the organisation have loaded.
 */
export const useAddProject = ({
  customer,
  onCreated,
  refetch,
}: {
  /** The organisation, by uuid: the wizard loads the rest (its metadata
   * checklist, credit, default affiliations) itself. */
  customer?: { uuid: string };
  onCreated?: (project: Project) => void;
  refetch?: () => unknown;
}) => {
  const grants = useProjectCreateGrants();
  const mayCreate = canCreateProject(grants.data, customer?.uuid);
  // The whole organisation, as the portal hands the wizard its workspace's:
  // whether it has a metadata checklist decides the wizard's second step.
  const fullCustomer = useQuery({
    queryKey: ['waldur-projects', 'customer', customer?.uuid],
    queryFn: () =>
      customersRetrieve({ path: { uuid: customer.uuid } }).then(
        (response) => response.data as ProjectCustomer,
      ),
    enabled: Boolean(customer?.uuid) && mayCreate,
    staleTime: 60_000,
  });
  const config = useQuery({
    queryKey: ['waldur-projects', 'config'],
    queryFn: fetchRuntimeConfig,
    staleTime: Infinity,
  });
  const { openDialog } = useModal();
  const canAdd = Boolean(config.data && fullCustomer.data) && mayCreate;
  const open = () =>
    openDialog(ProjectCreateDialog, {
      size: 'lg',
      formId: 'projectCreate',
      customer: fullCustomer.data,
      config: config.data,
      isStaff: grants.data?.isStaff,
      formatMoney: moneyFormatter(
        coreSetting<string>(config.data, 'CURRENCY_NAME'),
      ),
      onCreated,
      refetch,
    });
  return { canAdd, open };
};

/** What a nav's "Add project" row takes: its label and what it does. */
export interface AddProjectAction {
  label: string;
  onClick: () => void;
}

/**
 * Hands `children` the "Add project" action, or nothing for a user who may
 * not create a project in `customer`. A component, so it can sit inside the
 * app frame whose dialog host it opens the wizard in (`AppShell`).
 */
export const AddProjectAction = ({
  children,
  ...props
}: Parameters<typeof useAddProject>[0] & {
  children: (action: AddProjectAction | undefined) => ReactNode;
}) => {
  const { canAdd, open } = useAddProject(props);
  return (
    <>
      {children(
        canAdd ? { label: translate('Add project'), onClick: open } : undefined,
      )}
    </>
  );
};
