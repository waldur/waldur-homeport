import {
  FileTextIcon,
  ListChecksIcon,
  UserCircleIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import { ReactNode, useEffect } from 'react';
import { forgetOtherUsersSessionData } from 'waldur-auth-core';
import { translate } from 'waldur-i18n-runtime';
import { appIcon, AppShell, useCurrentUser } from 'waldur-shell';
import { LinkProvider, SidebarNavItem, SidebarSection } from 'waldur-ui';

import { portal } from './links';
import { MyProposalsPage } from './pages/MyProposalsPage';
import { PanelPage, PanelsPage } from './pages/PanelPage';
import { ProfilePage } from './pages/ProfilePage';
import { ProposalPage } from './pages/ProposalPage';
import { TasksPage } from './pages/TasksPage';
import { useChairedPanels } from './panel/queries';
import { useExpertTasks } from './queries';
import {
  navigate,
  PageKey,
  pageHref,
  renderLink,
  replace,
  useRoute,
} from './router';

/** Opens a page from the sidebar: the one already open adds no history
 * entry for Back to stop at. */
const open = (href: string) =>
  (window.location.pathname === href ? replace : navigate)(href);

/**
 * Forgets the report drafts the tab holds of anyone but the user, such as
 * someone signed in before who left without signing out here. Inside
 * AppShell, which knows the user.
 */
const OthersDraftsForgotten = () => {
  const userUuid = useCurrentUser()?.uuid;
  useEffect(() => {
    if (userUuid) forgetOtherUsersSessionData(userUuid);
  }, [userUuid]);
  return null;
};

/** Tasks, with how much is waiting. Inside AppShell, which knows the user. */
const TasksNavItem = ({ active }: { active: boolean }) => {
  const tasks = useExpertTasks();
  return (
    <SidebarNavItem
      icon={<ListChecksIcon size={20} weight="bold" />}
      label={translate('Tasks')}
      active={active}
      count={tasks.count || undefined}
      onClick={() => open(pageHref('tasks'))}
    />
  );
};

/**
 * Panels, for a user who chairs a domain panel in a coming cut-off; no
 * entry for anyone else. Inside AppShell, which knows the user.
 */
const PanelsNavItem = ({ active }: { active: boolean }) => {
  const { panels } = useChairedPanels();
  if (!panels.length) return null;
  return (
    <SidebarNavItem
      icon={<UsersThreeIcon size={20} weight="bold" />}
      label={translate('Panels')}
      active={active}
      onClick={() => open(pageHref('panels'))}
    />
  );
};

/** One of the app's own pages, in the sidebar. */
const AppNavItem = ({
  page,
  icon,
  label,
  active,
}: {
  page: PageKey;
  icon: ReactNode;
  label: string;
  active: boolean;
}) => (
  <SidebarNavItem
    icon={icon}
    label={label}
    active={active}
    onClick={() => open(pageHref(page))}
  />
);

/**
 * The Expert workspace: the few screens a call's expert (a rapporteur, a
 * panel chair, a pre-assigned expert, a pool member) needs, without the rest
 * of the portal. Tasks, the proposals open to the expert, each proposal,
 * and the expert's profile and availability are here.
 */
export const App = () => {
  const route = useRoute();

  return (
    <LinkProvider renderLink={renderLink}>
      <AppShell
        appName="expert-workspace"
        app={{
          icon: appIcon('identification-badge'),
          title: translate('Expert workspace'),
          description: translate(
            'Your tasks as an expert of a call: conflicts to confirm, invitations and reports.',
          ),
        }}
        logoutHref={portal.logout()}
        sidebarContent={
          <>
            <OthersDraftsForgotten />
            <SidebarSection>
              <TasksNavItem active={route.page === 'tasks'} />
              <AppNavItem
                page="proposals"
                icon={<FileTextIcon size={20} weight="bold" />}
                label={translate('My proposals')}
                active={route.page === 'proposals'}
              />
              <PanelsNavItem active={route.page === 'panels'} />
              <AppNavItem
                page="profile"
                icon={<UserCircleIcon size={20} weight="bold" />}
                label={translate('Profile & availability')}
                active={route.page === 'profile'}
              />
            </SidebarSection>
          </>
        }
      >
        {route.page === 'profile' ? (
          <ProfilePage />
        ) : route.page === 'panels' ? (
          route.roundUuid && route.panelUuid ? (
            <PanelPage
              key={`${route.roundUuid}:${route.panelUuid}`}
              roundUuid={route.roundUuid}
              panelUuid={route.panelUuid}
            />
          ) : (
            <PanelsPage />
          )
        ) : route.page === 'proposals' ? (
          route.proposalUuid ? (
            <ProposalPage
              key={route.proposalUuid}
              proposalUuid={route.proposalUuid}
            />
          ) : (
            <MyProposalsPage />
          )
        ) : (
          <TasksPage />
        )}
      </AppShell>
    </LinkProvider>
  );
};
