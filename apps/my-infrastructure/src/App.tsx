import {
  BuildingsIcon,
  ChartPieSliceIcon,
  CubeIcon,
  DatabaseIcon,
  FolderOpenIcon,
  HardDriveIcon,
  SquaresFourIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { FC, useEffect } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  organizationScopes,
  ScopeSectionsNav,
  ScopeSwitcher,
} from 'waldur-layout';
import {
  AddProjectAction,
  mergeOrganizations,
  useCreatableCustomers,
} from 'waldur-projects';
import { appIcon, AppShell } from 'waldur-shell';
import {
  BaseButton,
  LinkProvider,
  LoadingSpinner,
  NoResult,
  SidebarNavItem,
  SidebarSection,
} from 'waldur-ui';

import { KubernetesPage } from './pages/KubernetesPage';
import { NewVmPage } from './pages/NewVmPage';
import {
  ObjectStoragePage,
  StorageResourcePage,
} from './pages/ObjectStoragePage';
import { OrganizationOverviewPage } from './pages/OrganizationOverviewPage';
import { OverviewPage } from './pages/OverviewPage';
import { RequestedVmPage } from './pages/RequestedVmPage';
import { UsagePage } from './pages/UsagePage';
import { VirtualMachinesPage } from './pages/VirtualMachinesPage';
import { VmDetailPage } from './pages/VmDetailPage';
import { useProjects } from './queries';
import {
  isAppHref,
  navigate,
  onLinkClick,
  organizationHref,
  replace,
  SectionKey,
  sectionHref,
  useRoute,
} from './router';
import { useInfrastructureSettings } from './settings';

// LinkProvider contract: an empty link the caller fills. This app's pages
// navigate client-side; the portal's are plain links.
const renderLink = (to: string) => (
  // eslint-disable-next-line jsx-a11y/anchor-has-content
  <a href={to} onClick={isAppHref(to) ? onLinkClick(to) : undefined} />
);

const SECTIONS: { key: SectionKey; label: () => string; icon: JSX.Element }[] =
  [
    {
      key: 'overview',
      label: () => translate('Overview'),
      icon: <SquaresFourIcon size={20} weight="bold" />,
    },
    {
      key: 'vms',
      label: () => translate('Virtual machines'),
      icon: <HardDriveIcon size={20} weight="bold" />,
    },
    {
      key: 'k8s',
      label: () => translate('Kubernetes'),
      icon: <CubeIcon size={20} weight="bold" />,
    },
    {
      key: 'storage',
      label: () => translate('Object storage'),
      icon: <DatabaseIcon size={20} weight="bold" />,
    },
    {
      key: 'usage',
      label: () => translate('Usage & billing'),
      icon: <ChartPieSliceIcon size={20} weight="bold" />,
    },
  ];

/**
 * The projects, each with its sections: those the operator has not turned
 * off. Rendered inside the shell, whose current user carries the settings.
 */
const ProjectsNav: FC<{
  scopes: { id: string; title: string }[];
  activeScopeId?: string;
  activeSection?: SectionKey;
  addAction?: { label: string; onClick: () => void };
}> = ({ scopes, activeScopeId, activeSection, addAction }) => {
  const settings = useInfrastructureSettings();
  const hidden: SectionKey[] = [
    ...(settings.showKubernetes ? [] : (['k8s'] as SectionKey[])),
    ...(settings.showObjectStorage ? [] : (['storage'] as SectionKey[])),
  ];
  return (
    <ScopeSectionsNav<SectionKey>
      label={translate('PROJECTS')}
      scopes={scopes}
      sections={SECTIONS.filter((section) => !hidden.includes(section.key)).map(
        (section) => ({
          key: section.key,
          label: section.label(),
          icon: section.icon,
        }),
      )}
      activeScopeId={activeScopeId}
      activeSection={activeSection}
      onSelect={(projectUuid, section) =>
        navigate(sectionHref(projectUuid, section))
      }
      addAction={addAction}
    />
  );
};

export const App = () => {
  const route = useRoute();
  const projects = useProjects();
  const list = projects.data ?? [];
  const onOrganizationPage = !!route.customerUuid;
  const project = onOrganizationPage
    ? undefined
    : (list.find((item) => item.uuid === route.projectUuid) ?? list[0]);
  // The organisations: those of the user's projects, and those they may
  // create a project in, so an owner with no project yet can make the first.
  // The one shown is the overview's own, or the current project's; the
  // sidebar lists its projects, and switching organisation opens its
  // overview.
  const creatable = useCreatableCustomers();
  const organizations = mergeOrganizations(organizationScopes(list), creatable);
  const organization = organizations.find(
    (item) => item.id === (route.customerUuid ?? project?.customer_uuid),
  );
  const orgProjects = list.filter(
    (item) => item.customer_uuid === organization?.id,
  );
  const selectOrganization = (customerUuid: string) =>
    navigate(organizationHref(customerUuid));
  // "Add project" in the organisation shown, on its overview as on a
  // project's page.
  const addProjectProps = {
    customer: organization ? { uuid: organization.id } : undefined,
    refetch: () => projects.refetch(),
    onCreated: (created: { uuid: string }) =>
      navigate(sectionHref(created.uuid, 'overview')),
  };

  // The app's root opens the first organization's overview, and an unknown
  // project or organisation falls back the same way: put it in the URL, so
  // a link to the page shows the same thing.
  // Only once the projects are in: the organisations one may create projects
  // in can arrive first, and a project's page must not be read as unknown
  // before its project has loaded.
  const firstOrganization = organizations[0]?.id;
  const projectsLoaded = projects.isSuccess;
  useEffect(() => {
    if (!firstOrganization || !projectsLoaded) return;
    if (onOrganizationPage) {
      if (!organization) replace(organizationHref(firstOrganization));
    } else if (!route.projectUuid || !project) {
      replace(organizationHref(firstOrganization));
    } else if (project.uuid !== route.projectUuid) {
      replace(sectionHref(project.uuid, route.section));
    }
  }, [
    firstOrganization,
    projectsLoaded,
    onOrganizationPage,
    organization,
    project,
    route.projectUuid,
    route.section,
  ]);

  return (
    <LinkProvider renderLink={renderLink}>
      <AppShell
        appName="my-infrastructure"
        app={{
          icon: appIcon('cloud'),
          title: translate('My infrastructure'),
          description: translate(
            "Your projects' compute quota and virtual machines.",
          ),
        }}
        orgSwitcher={
          <ScopeSwitcher
            label={translate('Organizations')}
            scopes={organizations}
            selectedId={organization?.id}
            onSelect={selectOrganization}
          />
        }
        sidebarContent={
          <>
            {organization ? (
              <SidebarSection>
                <SidebarNavItem
                  icon={<BuildingsIcon size={20} weight="bold" />}
                  label={translate('Overview')}
                  active={onOrganizationPage}
                  onClick={() => navigate(organizationHref(organization.id))}
                />
              </SidebarSection>
            ) : null}
            <AddProjectAction {...addProjectProps}>
              {(addAction) => (
                <ProjectsNav
                  scopes={orgProjects.map((item) => ({
                    id: item.uuid,
                    title: item.name,
                  }))}
                  activeScopeId={project?.uuid}
                  activeSection={route.section}
                  addAction={addAction}
                />
              )}
            </AddProjectAction>
          </>
        }
      >
        {projects.isLoading ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <LoadingSpinner />
          </div>
        ) : projects.isError ? (
          <div className="p-6">
            <NoResult
              icon={<WarningCircleIcon weight="bold" size={24} />}
              title={translate('Could not load your projects')}
              message={translate('Check your connection and try again.')}
              actions={
                <BaseButton
                  variant="tertiary"
                  size="lg"
                  label={translate('Try again')}
                  onClick={() => projects.refetch()}
                />
              }
            />
          </div>
        ) : !organizations.length ? (
          <div className="p-6">
            <NoResult
              icon={<FolderOpenIcon weight="bold" size={24} />}
              title={translate('You are not in any project yet')}
              message={translate(
                'Your infrastructure lives in projects. Ask your organization to add you to one.',
              )}
              noAction
            />
          </div>
        ) : onOrganizationPage && organization && !orgProjects.length ? (
          // An organization the user may create projects in but has none of
          // yet: offer the first.
          <div className="p-6">
            <AddProjectAction {...addProjectProps}>
              {(addAction) => (
                <NoResult
                  icon={<FolderOpenIcon weight="bold" size={24} />}
                  title={translate('No project in {organization} yet', {
                    organization: organization.name,
                  })}
                  message={translate(
                    'Your infrastructure lives in projects. Create the first one to order a platform for it.',
                  )}
                  noAction={!addAction}
                  actions={
                    addAction ? (
                      <BaseButton
                        variant="primary"
                        label={addAction.label}
                        onClick={addAction.onClick}
                      />
                    ) : undefined
                  }
                />
              )}
            </AddProjectAction>
          </div>
        ) : onOrganizationPage ? (
          organization ? (
            <OrganizationOverviewPage
              key={organization.id}
              organization={{ uuid: organization.id, name: organization.name }}
              projects={orgProjects}
            />
          ) : null
        ) : !project ? null : route.section === 'usage' ? (
          <UsagePage key={project.uuid} project={project} />
        ) : route.section === 'k8s' ? (
          <KubernetesPage key={project.uuid} project={project} />
        ) : route.section === 'storage' && route.storageUuid ? (
          <StorageResourcePage
            key={route.storageUuid}
            project={project}
            resourceUuid={route.storageUuid}
          />
        ) : route.section === 'storage' ? (
          <ObjectStoragePage key={project.uuid} project={project} />
        ) : route.section === 'vms' && route.creating ? (
          <NewVmPage key={project.uuid} project={project} />
        ) : route.section === 'vms' && route.vmUuid ? (
          <VmDetailPage
            key={route.vmUuid}
            project={project}
            vmUuid={route.vmUuid}
          />
        ) : route.section === 'vms' && route.requestedUuid ? (
          <RequestedVmPage
            key={route.requestedUuid}
            project={project}
            resourceUuid={route.requestedUuid}
          />
        ) : route.section === 'vms' ? (
          <VirtualMachinesPage key={project.uuid} project={project} />
        ) : (
          <OverviewPage key={project.uuid} project={project} />
        )}
      </AppShell>
    </LinkProvider>
  );
};
