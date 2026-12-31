import { MegaphoneIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { createFetcher } from 'waldur-api-client';
import { formatDate, formatDaysUntil, translate } from 'waldur-i18n-runtime';
import {
  MyTask,
  Proposal,
  proposalProposalsList,
  ProposalStates,
} from 'waldur-js-client';
import { Page, PageHeader, SectionCard } from 'waldur-layout';
import { ProposalStateBadge, SubmissionDeadlineField } from 'waldur-proposals';
import { Column, SimpleTable, Table, useTable } from 'waldur-table';
import {
  AlertItem,
  AppLink,
  Badge,
  BaseButton,
  buttonVariants,
  TextLink,
} from 'waldur-ui';

import { proposalUrl } from '../links';
import { useApplicantTasks } from '../queries';
import { pageHref } from '../router';

const fetchProposals = createFetcher(proposalProposalsList);

const DRAFT: ProposalStates[] = ['draft'];
const SUBMITTED: ProposalStates[] = [
  'submitted',
  'in_review',
  'accepted',
  'rejected',
  'canceled',
];

const OpenCallsLink = () => (
  <AppLink
    to={pageHref('calls')}
    className={buttonVariants({ variant: 'primary' })}
  >
    <MegaphoneIcon weight="bold" size={16} />
    {translate('Open calls')}
  </AppLink>
);

const DueCell = ({ row }: { row: MyTask }) =>
  row.due_at ? (
    <span className="flex flex-col items-start gap-0.5">
      <span className="whitespace-nowrap">{formatDate(row.due_at)}</span>
      {row.is_overdue ? (
        <Badge variant="danger" size="sm" shape="pill">
          {translate('Overdue')}
        </Badge>
      ) : (
        <span className="text-xs">{formatDaysUntil(row.due_at)}</span>
      )}
    </span>
  ) : null;

const getTaskColumns = (): Column<MyTask>[] => [
  {
    title: translate('What to do'),
    render: ({ row }) => (
      <TextLink to={proposalUrl(row.proposal_uuid, row.target_section)}>
        {row.needed_label}
      </TextLink>
    ),
  },
  { title: translate('Proposal'), render: ({ row }) => row.proposal_name },
  { title: translate('Call'), render: ({ row }) => row.call_name },
  { title: translate('Due'), render: DueCell },
];

/** What waits for the applicant; nothing at all when nothing does. */
const WaitingForYou = () => {
  const tasks = useApplicantTasks();
  // A failed refetch keeps the list it had loaded.
  if (tasks.isLoadingError) {
    return (
      <AlertItem
        variant="warning"
        type="floating"
        title={translate('Could not load what waits for you')}
        actions={
          <BaseButton
            size="sm"
            variant="tertiary"
            label={translate('Reload')}
            onClick={() => tasks.refetch()}
          />
        }
      />
    );
  }
  if (!tasks.data?.length) return null;
  return (
    <SectionCard title={translate('Waiting for you')}>
      <SimpleTable rows={tasks.data} columns={getTaskColumns()} rowKey="key" />
    </SectionCard>
  );
};

const nameColumn = (): Column<Proposal> => ({
  id: 'proposal',
  title: translate('Proposal'),
  render: ({ row }) => (
    <TextLink to={proposalUrl(row.uuid)}>{row.name}</TextLink>
  ),
});

const callColumn = (): Column<Proposal> => ({
  id: 'call',
  title: translate('Call'),
  render: ({ row }) => row.call_name,
});

/** The user's drafts, the one that closes first on top. */
const Drafts = () => {
  const filter = useMemo(
    () => ({ as_role: 'applicant', state: DRAFT, o: 'round__cutoff_time' }),
    [],
  );
  const tableProps = useTable({
    table: 'applicant-drafts',
    fetchData: fetchProposals,
    filter,
    queryField: 'name',
  });
  return (
    <Table<Proposal>
      {...tableProps}
      title={translate('Drafts')}
      columns={[
        nameColumn(),
        callColumn(),
        {
          id: 'deadline',
          title: translate('Submission deadline'),
          render: SubmissionDeadlineField,
        },
      ]}
      verboseName={translate('Drafts')}
      emptyMessage={translate(
        'You have no draft. Pick an open call to start a proposal.',
      )}
      placeholderActions={<OpenCallsLink />}
      placeholderHasRetry={false}
      minHeight="auto"
    />
  );
};

/** What the user has submitted, newest first. */
const Submitted = () => {
  const filter = useMemo(
    () => ({ as_role: 'applicant', state: SUBMITTED, o: '-created' }),
    [],
  );
  const tableProps = useTable({
    table: 'applicant-submitted',
    fetchData: fetchProposals,
    filter,
    queryField: 'name',
  });
  return (
    <Table<Proposal>
      {...tableProps}
      title={translate('Submitted proposals')}
      columns={[
        nameColumn(),
        callColumn(),
        {
          id: 'state',
          title: translate('State'),
          render: ({ row }) => <ProposalStateBadge row={row} />,
        },
      ]}
      hasQuery
      verboseName={translate('Submitted proposals')}
      emptyMessage={translate('You have not submitted a proposal yet.')}
      placeholderHasRetry={false}
      minHeight="auto"
    />
  );
};

/**
 * The proposals whose team the user is on: what waits for them, the drafts
 * with their deadlines, and the submitted ones. Someone who also evaluates
 * or runs calls sees only the proposals they apply with.
 */
export const MyProposalsPage = () => (
  <Page>
    <PageHeader
      title={translate('My proposals')}
      description={translate(
        'The proposals you apply with, alone or in a team.',
      )}
    />
    <WaitingForYou />
    <Drafts />
    <Submitted />
  </Page>
);
