import { FileTextIcon, MegaphoneIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { useRoleNames } from 'waldur-proposals';
import { appIcon, AppShell } from 'waldur-shell';
import { LinkProvider, SidebarNavItem, SidebarSection } from 'waldur-ui';

import { portal } from './links';
import { MyProposalsPage } from './pages/MyProposalsPage';
import { OpenCallsPage } from './pages/OpenCallsPage';
import { ProposalPage } from './pages/ProposalPage';
import { useApplicantTasks } from './queries';
import { navigate, pageHref, renderLink, replace, useRoute } from './router';

/** Opens a page from the sidebar: the one already open adds no history
 * entry for Back to stop at. */
const open = (href: string) =>
  (window.location.pathname === href ? replace : navigate)(href);

/** My proposals, with how much waits for the applicant. Inside AppShell,
 * which knows the user. */
const MyProposalsNavItem = ({ active }: { active: boolean }) => {
  const tasks = useApplicantTasks();
  return (
    <SidebarNavItem
      icon={<FileTextIcon size={20} weight="bold" />}
      label={translate('My proposals')}
      active={active}
      count={tasks.data?.length || undefined}
      onClick={() => open(pageHref('proposals'))}
    />
  );
};

/**
 * The Applicant workspace: what someone applying to calls needs, without the
 * rest of the portal. Any signed-in user may be one: a first-time applicant
 * holds no role yet.
 */
export const App = () => {
  useRoleNames();
  const { page, proposalUuid } = useRoute();
  return (
    <LinkProvider renderLink={renderLink}>
      <AppShell
        appName="applicant-workspace"
        app={{
          icon: appIcon('note-pencil'),
          title: translate('Applicant workspace'),
          description: translate(
            'Find an open call, write and submit a proposal and follow your own.',
          ),
        }}
        logoutHref={portal.logout()}
        sidebarContent={
          <SidebarSection>
            <MyProposalsNavItem active={page === 'proposals'} />
            <SidebarNavItem
              icon={<MegaphoneIcon size={20} weight="bold" />}
              label={translate('Open calls')}
              active={page === 'calls'}
              onClick={() => open(pageHref('calls'))}
            />
          </SidebarSection>
        }
      >
        {page === 'calls' ? (
          <OpenCallsPage />
        ) : proposalUuid ? (
          // Keyed: nothing typed in one proposal's form reaches another's.
          <ProposalPage key={proposalUuid} proposalUuid={proposalUuid} />
        ) : (
          <MyProposalsPage />
        )}
      </AppShell>
    </LinkProvider>
  );
};
