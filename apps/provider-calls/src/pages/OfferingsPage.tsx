import { useQuery } from '@tanstack/react-query';
import { ReactNode, useMemo } from 'react';
import { createFetcher } from 'waldur-api-client';
import { formatDate, translate } from 'waldur-i18n-runtime';
import {
  CallOfferingComponentBounds,
  CallPoolSummary,
  NestedRound,
  proposalPublicCallsOfferingRequestChecklistRetrieve,
  proposalRequestedOfferingsList,
  ProviderRequestedOffering,
} from 'waldur-js-client';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import {
  componentLabel,
  componentUnit,
  formatComponentAmount,
} from 'waldur-proposals';
import {
  Column,
  SimpleTable,
  Table,
  useStableColumns,
  useTable,
} from 'waldur-table';
import { Badge } from 'waldur-ui';

import { PAGE_TITLES, PortalLink } from '../components';
import { DASH } from '../format';
import { providerOfferingUrl, publicCallUrl } from '../links';
import { Provider } from '../providers';

const fetchOfferings = createFetcher(proposalRequestedOfferingsList);

/** "All rounds" for an offering open to every round of its call. */
const roundsText = (rounds: NestedRound[]) =>
  rounds.length
    ? rounds.map((round) => round.name || round.slug || DASH).join(', ')
    : translate('All rounds');

const getColumns = (
  providerUuid: string,
): Column<ProviderRequestedOffering>[] => [
  {
    id: 'offering',
    orderField: 'offering__name',
    title: translate('Offering'),
    render: ({ row }) => (
      <PortalLink href={providerOfferingUrl(providerUuid, row.offering_uuid)}>
        {row.offering_name}
      </PortalLink>
    ),
  },
  {
    id: 'call',
    orderField: 'call__name',
    title: translate('Call'),
    render: ({ row }) => (
      <span className="flex items-center gap-2">
        <PortalLink href={publicCallUrl(row.call_uuid)}>
          {row.call_name}
        </PortalLink>
        {row.call_state === 'draft' ? (
          <Badge variant="neutral" shape="pill">
            {translate('Draft')}
          </Badge>
        ) : null}
      </span>
    ),
  },
  {
    id: 'rounds',
    title: translate('Rounds'),
    render: ({ row }) => roundsText(row.rounds),
  },
  {
    id: 'form',
    title: translate('Request questions'),
    render: ({ row }) => row.request_checklist_name || translate('None'),
  },
  {
    id: 'proposals',
    title: translate('Proposals'),
    render: ({ row }) => row.proposals_count,
  },
];

/** A part of the expanded row: a heading over what the call set. */
const Terms = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2">
    <h4 className="text-sm font-semibold text-primary">{title}</h4>
    {children}
  </section>
);

const unitOf = (
  row: ProviderRequestedOffering,
  type: string,
): string | undefined => {
  const component = row.components.find((item) => item.type === type);
  return component ? componentUnit(component) : undefined;
};

const nameOf = (row: ProviderRequestedOffering, type: string): string => {
  const component = row.components.find((item) => item.type === type);
  return component ? componentLabel(component) : type;
};

const RulesTable = ({ row }: { row: ProviderRequestedOffering }) => {
  const columns = useMemo<Column<CallOfferingComponentBounds>[]>(
    () => [
      {
        id: 'component',
        title: translate('Component'),
        render: ({ row: rule }) => nameOf(row, rule.component_type),
      },
      {
        id: 'min',
        title: translate('Minimum per proposal'),
        render: ({ row: rule }) =>
          formatComponentAmount(
            rule.min_per_proposal,
            unitOf(row, rule.component_type),
          ),
      },
      {
        id: 'max',
        title: translate('Maximum per proposal'),
        render: ({ row: rule }) =>
          formatComponentAmount(
            rule.max_per_proposal,
            unitOf(row, rule.component_type),
          ),
      },
      {
        id: 'default',
        title: translate('Default'),
        render: ({ row: rule }) =>
          rule.is_fixed
            ? translate('{amount} (fixed)', {
                amount: formatComponentAmount(
                  rule.default_amount,
                  unitOf(row, rule.component_type),
                ),
              })
            : formatComponentAmount(
                rule.default_amount,
                unitOf(row, rule.component_type),
              ),
      },
    ],
    [row],
  );
  return <SimpleTable columns={columns} rows={row.component_rules} />;
};

const PoolsTable = ({ row }: { row: ProviderRequestedOffering }) => {
  const columns = useMemo<Column<CallPoolSummary>[]>(
    () => [
      {
        id: 'component',
        title: translate('Component'),
        render: ({ row: pool }) => nameOf(row, pool.component_type),
      },
      {
        id: 'round',
        title: translate('Round'),
        render: ({ row: pool }) => pool.round_name || translate('All rounds'),
      },
      {
        id: 'offered',
        title: translate('Awarded in total'),
        render: ({ row: pool }) =>
          formatComponentAmount(
            pool.offered_total,
            unitOf(row, pool.component_type),
          ),
      },
    ],
    [row],
  );
  return (
    // A component has a call-wide pool and one per round, so rows are keyed by
    // position.
    <SimpleTable columns={columns} rows={row.pools} />
  );
};

const RoundsTable = ({ rounds }: { rounds: NestedRound[] }) => {
  const columns = useMemo<Column<NestedRound>[]>(
    () => [
      {
        id: 'name',
        title: translate('Round'),
        render: ({ row }) => row.name || row.slug || DASH,
      },
      {
        id: 'opens',
        title: translate('Opens'),
        render: ({ row }) => formatDate(row.start_time),
      },
      {
        id: 'closes',
        title: translate('Closes'),
        render: ({ row }) =>
          row.cutoff_time ? formatDate(row.cutoff_time) : DASH,
      },
    ],
    [],
  );
  return <SimpleTable columns={columns} rows={rounds} />;
};

/**
 * The questions applicants answer on each request for the offering. The call
 * serves them once it is active, to whoever sees the call; a draft call's
 * form can still change.
 */
const RequestQuestions = ({ row }: { row: ProviderRequestedOffering }) => {
  const enabled = Boolean(row.request_checklist) && row.call_state !== 'draft';
  const form = useQuery({
    queryKey: ['provider-calls', 'request-questions', row.call_uuid, row.uuid],
    queryFn: async () =>
      (
        await proposalPublicCallsOfferingRequestChecklistRetrieve({
          path: { uuid: row.call_uuid, obj_uuid: row.uuid },
          query: { include_all: true },
          throwOnError: true,
        })
      ).data,
    enabled,
    staleTime: 5 * 60_000,
  });
  if (!row.request_checklist) {
    return (
      <p className="text-sm text-tertiary">
        {translate('The call asks no questions on requests for this offering.')}
      </p>
    );
  }
  if (!enabled) {
    return (
      <p className="text-sm text-tertiary">
        {translate(
          'The call uses the form {form}. Its questions are shown once the call is active.',
          { form: row.request_checklist_name ?? DASH },
        )}
      </p>
    );
  }
  return (
    <QueryState
      query={form}
      errorTitle={translate('Could not load the request questions')}
      isEmpty={!form.data?.questions.length}
      empty={
        <p className="text-sm text-tertiary">
          {translate('The form has no questions yet.')}
        </p>
      }
    >
      {() => (
        <ol className="flex list-decimal flex-col gap-1 ps-5 text-sm">
          {form.data.questions.map((question) => (
            <li key={question.uuid}>
              {question.description}
              {question.required ? (
                <span className="text-tertiary">
                  {' '}
                  {translate('(required)')}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </QueryState>
  );
};

/** What the call asks of the offering, shown when its row is expanded. */
const OfferingTerms = ({ row }: { row: ProviderRequestedOffering }) => (
  <div className="grid grid-cols-1 gap-6 p-4 lg:grid-cols-2">
    <Terms title={translate('What a proposal may request')}>
      {row.plan_details?.name ? (
        <p className="text-sm text-secondary">
          {translate('Plan: {plan}', { plan: row.plan_details.name })}
        </p>
      ) : null}
      {row.component_rules.length ? (
        <RulesTable row={row} />
      ) : (
        <p className="text-sm text-tertiary">
          {translate('The call sets no limits per proposal.')}
        </p>
      )}
    </Terms>
    <Terms title={translate('What the call awards')}>
      {row.pools.length ? (
        <PoolsTable row={row} />
      ) : (
        <p className="text-sm text-tertiary">
          {translate('The call sets no budget for this offering.')}
        </p>
      )}
    </Terms>
    <Terms title={translate('Rounds open to the offering')}>
      {row.rounds.length ? (
        <RoundsTable rounds={row.rounds} />
      ) : (
        <p className="text-sm text-tertiary">
          {translate('Every round of the call.')}
        </p>
      )}
    </Terms>
    <Terms title={translate('Questions on each request')}>
      <RequestQuestions row={row} />
    </Terms>
  </div>
);

/**
 * The offerings a provider has agreed to offer in calls, with what each call
 * asks of them. Calls that are archived ask nothing more and are left out;
 * pending and declined invitations stay on Call invitations.
 */
export const OfferingsPage = ({ provider }: { provider?: Provider }) => {
  const providerUuid = provider?.uuid;
  const filter = useMemo(
    () => ({
      provider_uuid: providerUuid,
      state: ['accepted'],
      call_state: ['draft', 'active'],
      // An offering's calls side by side, until a column header is clicked.
      // One comma-separated value: the ordering filter reads only the last
      // of repeated o= parameters.
      o: 'offering__name,call__name',
    }),
    [providerUuid],
  );
  const tableProps = useTable({
    table: 'provider-calls-offerings',
    fetchData: fetchOfferings,
    filter,
  });
  const columns = useStableColumns(getColumns(providerUuid));

  return (
    <Page>
      <PageHeader
        title={PAGE_TITLES.offerings()}
        description={translate(
          'The offerings you have agreed to offer in calls, and what each call asks of them: rounds, limits per proposal, budget and the questions applicants answer.',
        )}
      />
      {provider ? (
        <Table
          {...tableProps}
          columns={columns}
          expandableRow={OfferingTerms}
          // The page header names the list.
          hasActionBar={false}
          emptyMessage={translate(
            'None of your offerings is in an open or upcoming call. Accept a call invitation to add one.',
          )}
        />
      ) : null}
    </Page>
  );
};
