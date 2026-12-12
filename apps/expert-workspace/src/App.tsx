import {
  FileTextIcon,
  ListChecksIcon,
  UserCircleIcon,
} from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { appIcon, AppShell } from 'waldur-shell';
import { LinkProvider, SidebarNavItem, SidebarSection } from 'waldur-ui';

import {
  portal,
  portalEvaluatorRolesUrl,
  portalReviewerProfileUrl,
} from './links';
import { TasksPage } from './pages/TasksPage';
import { useExpertTasks } from './queries';
import { pageHref, renderLink, replace, useRoute } from './router';

/** Tasks, with how much is waiting. Inside AppShell, which knows the user. */
const TasksNavItem = ({ active }: { active: boolean }) => {
  const tasks = useExpertTasks();
  return (
    <SidebarNavItem
      icon={<ListChecksIcon size={20} weight="bold" />}
      label={translate('Tasks')}
      active={active}
      count={tasks.count || undefined}
      // The page already open: no history entry for Back to stop at.
      onClick={() => replace(pageHref('tasks'))}
    />
  );
};

/**
 * The Expert workspace: the few screens a call's expert (a rapporteur, a
 * panel chair, a pre-assigned expert, a pool member) needs, without the rest
 * of the portal. Tasks is here; the expert's proposals and reviewer profile
 * still open in the portal until their pages join the app.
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
            <SidebarSection>
              <TasksNavItem active={route.page === 'tasks'} />
            </SidebarSection>
            <SidebarSection label={translate('IN THE PORTAL')}>
              <SidebarNavItem
                icon={<FileTextIcon size={20} weight="bold" />}
                label={translate('Assigned proposals')}
                href={portalEvaluatorRolesUrl()}
              />
              <SidebarNavItem
                icon={<UserCircleIcon size={20} weight="bold" />}
                label={translate('Reviewer profile')}
                href={portalReviewerProfileUrl()}
              />
            </SidebarSection>
          </>
        }
      >
        <TasksPage />
      </AppShell>
    </LinkProvider>
  );
};
