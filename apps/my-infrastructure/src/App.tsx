import {
  ChartPieSliceIcon,
  CubeIcon,
  HardDriveIcon,
  ShoppingCartSimpleIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';
import { useEffect } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { AppShell } from 'waldur-shell';
import {
  BaseButton,
  EmptyState,
  LinkProvider,
  LoadingSpinner,
  SidebarMenuTree,
  SidebarModeCard,
  SidebarNavItem,
  SidebarSection,
  WaldurLogo,
} from 'waldur-ui';

import { KubernetesPage } from './pages/KubernetesPage';
import { NewVmPage } from './pages/NewVmPage';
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
  replace,
  SectionKey,
  sectionHref,
  useRoute,
} from './router';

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
      key: 'usage',
      label: () => translate('Usage & billing'),
      icon: <ChartPieSliceIcon size={20} weight="bold" />,
    },
  ];

export const App = () => {
  const route = useRoute();
  const projects = useProjects();
  const list = projects.data ?? [];
  const project =
    list.find((item) => item.uuid === route.projectUuid) ?? list[0];

  // The app's root shows the first project: put it in the URL, so a link to
  // the page shows the same project.
  useEffect(() => {
    if (project && project.uuid !== route.projectUuid) {
      replace(sectionHref(project.uuid, route.section));
    }
  }, [project, route.projectUuid, route.section]);

  return (
    <LinkProvider renderLink={renderLink}>
      <AppShell
        appName="my-infrastructure"
        logo={<WaldurLogo />}
        sidebarHeader={
          <SidebarModeCard
            icon={<ShoppingCartSimpleIcon size={22} weight="bold" />}
            title={translate('My infrastructure')}
            subtitle={translate('Create, monitor, pay per use')}
          />
        }
        sidebarContent={
          list.length ? (
            <SidebarSection label={translate('PROJECTS')}>
              <SidebarMenuTree
                items={list.map((item) => ({
                  id: item.uuid,
                  title: item.name,
                  children: SECTIONS.map((section) => ({
                    id: `${item.uuid}:${section.key}`,
                    title: section.label(),
                  })),
                }))}
                // The selected project stays open; opening another moves to it.
                openId={project?.uuid}
                onToggle={(id) => (open) => {
                  if (open) navigate(sectionHref(id, 'overview'));
                }}
                maxVisibleItems={8}
                moreLabel={(count) => translate('Show {count} more', { count })}
                lessLabel={translate('Show less')}
                renderItem={(item) => {
                  const [projectUuid, key] = item.id.split(':') as [
                    string,
                    SectionKey,
                  ];
                  const section = SECTIONS.find((s) => s.key === key);
                  return (
                    <SidebarNavItem
                      key={item.id}
                      icon={section.icon}
                      label={section.label()}
                      active={
                        projectUuid === project?.uuid && key === route.section
                      }
                      onClick={() => navigate(sectionHref(projectUuid, key))}
                    />
                  );
                }}
              />
            </SidebarSection>
          ) : null
        }
      >
        {projects.isLoading ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <LoadingSpinner />
          </div>
        ) : projects.isError ? (
          <div className="p-6">
            <EmptyState
              title={translate('Could not load your projects')}
              message={translate('Check your connection and try again.')}
              action={
                <BaseButton
                  variant="secondary"
                  label={translate('Try again')}
                  onClick={() => projects.refetch()}
                />
              }
            />
          </div>
        ) : !project ? (
          <div className="p-6">
            <EmptyState
              title={translate('You are not in any project yet')}
              message={translate(
                'Your infrastructure lives in projects. Ask your organisation to add you to one.',
              )}
            />
          </div>
        ) : route.section === 'usage' ? (
          <UsagePage key={project.uuid} project={project} />
        ) : route.section === 'k8s' ? (
          <KubernetesPage key={project.uuid} project={project} />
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
