import {
  ChartPieSliceIcon,
  CubeIcon,
  FolderOpenIcon,
  KeyIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  organizationScopes,
  QueryState,
  ScopeSectionsNav,
  ScopeSwitcher,
} from 'waldur-layout';
import {
  AddProjectAction,
  mergeOrganizations,
  useCreatableCustomers,
} from 'waldur-projects';
import { appIcon, AppShell } from 'waldur-shell';
import { BaseButton, LinkProvider, NoResult } from 'waldur-ui';

import { portal } from './links';
import { AddServicePage } from './pages/AddServicePage';
import { KeysPage } from './pages/KeysPage';
import { ModelsPage } from './pages/ModelsPage';
import { OverviewPage } from './pages/OverviewPage';
import { UsagePage } from './pages/UsagePage';
import { useProjects } from './queries';
import {
  navigate,
  renderLink,
  replace,
  SectionKey,
  sectionHref,
  useRoute,
} from './router';

/** The sections under each project in the sidebar; "Add a service" is
 * reached from the pages, not listed. */
const sections = () => [
  {
    key: 'overview' as const,
    label: translate('Overview'),
    icon: <SquaresFourIcon size={20} weight="bold" />,
  },
  {
    key: 'models' as const,
    label: translate('Models'),
    icon: <CubeIcon size={20} weight="bold" />,
  },
  {
    key: 'keys' as const,
    label: translate('API keys'),
    icon: <KeyIcon size={20} weight="bold" />,
  },
  {
    key: 'usage' as const,
    label: translate('Usage & limits'),
    icon: <ChartPieSliceIcon size={20} weight="bold" />,
  },
];

export const App = () => {
  const route = useRoute();
  const projects = useProjects();
  const list = projects.data ?? [];
  const project =
    list.find((item) => item.uuid === route.projectUuid) ?? list[0];
  // The organizations: those of the user's projects, and those they may
  // create a project in, so an owner with no project yet can make the first.
  // The sidebar lists the selected one's projects; switching organization
  // moves to its first project, on the same section.
  const creatable = useCreatableCustomers();
  const organizations = mergeOrganizations(organizationScopes(list), creatable);
  const [pickedOrganization, setPickedOrganization] = useState<string>();
  const organizationUuid =
    project?.customer_uuid ?? pickedOrganization ?? organizations[0]?.id;
  const organization = organizations.find(
    (item) => item.id === organizationUuid,
  );
  const orgProjects = list.filter(
    (item) => item.customer_uuid === organizationUuid,
  );
  const selectOrganization = (customerUuid: string) => {
    const first = list.find((item) => item.customer_uuid === customerUuid);
    if (first) {
      navigate(sectionHref(first.uuid, route.section));
    } else {
      setPickedOrganization(customerUuid);
    }
  };
  const addProjectProps = {
    customer: organization ? { uuid: organization.id } : undefined,
    refetch: () => projects.refetch(),
    onCreated: (created: { uuid: string }) =>
      navigate(sectionHref(created.uuid, 'overview')),
  };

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
        appName="ai-inference"
        app={{
          icon: appIcon('sparkle'),
          title: translate('AI inference'),
          description: translate(
            "Models, API keys and spend of your projects' inference services.",
          ),
        }}
        logoutHref={portal.logout()}
        orgSwitcher={
          <ScopeSwitcher
            label={translate('Organizations')}
            scopes={organizations}
            selectedId={organization?.id}
            onSelect={selectOrganization}
          />
        }
        sidebarContent={
          <AddProjectAction {...addProjectProps}>
            {(addAction) => (
              <ScopeSectionsNav<SectionKey>
                label={translate('PROJECTS')}
                scopes={orgProjects.map((item) => ({
                  id: item.uuid,
                  title: item.name,
                }))}
                sections={sections()}
                activeScopeId={project?.uuid}
                activeSection={route.section}
                onSelect={(projectUuid, section) =>
                  navigate(sectionHref(projectUuid, section))
                }
                addAction={addAction}
              />
            )}
          </AddProjectAction>
        }
      >
        <QueryState
          query={projects}
          placement="fill"
          errorTitle={translate('Could not load your projects')}
          isEmpty={!project}
          empty={
            <AddProjectAction {...addProjectProps}>
              {(addAction) => (
                <NoResult
                  icon={<FolderOpenIcon weight="bold" size={24} />}
                  title={translate('You are not in any project yet')}
                  message={
                    addAction
                      ? translate(
                          'Inference services are ordered for projects. Create one in {organization}, or ask to be added to one.',
                          { organization: organization?.name },
                        )
                      : translate(
                          'Inference services are ordered for projects. Ask your organization to add you to one.',
                        )
                  }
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
          }
        >
          {() =>
            route.section === 'models' ? (
              <ModelsPage key={project.uuid} project={project} />
            ) : route.section === 'keys' ? (
              <KeysPage key={project.uuid} project={project} />
            ) : route.section === 'add' ? (
              <AddServicePage key={project.uuid} project={project} />
            ) : route.section === 'usage' ? (
              <UsagePage key={project.uuid} project={project} />
            ) : (
              <OverviewPage key={project.uuid} project={project} />
            )
          }
        </QueryState>
      </AppShell>
    </LinkProvider>
  );
};
