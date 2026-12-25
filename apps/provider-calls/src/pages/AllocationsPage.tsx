import { DateTime } from 'luxon';
import { ReactNode, useMemo } from 'react';
import { createFetcher } from 'waldur-api-client';
import { formatDate, parseCalendarDate, translate } from 'waldur-i18n-runtime';
import {
  marketplaceProviderResourcesList,
  OfferingTeamSlot,
  Resource,
  ResourceState,
} from 'waldur-js-client';
import { Page, PageHeader } from 'waldur-layout';
import { OrderAwardLimits } from 'waldur-proposals';
import {
  Column,
  SelectFilter,
  Table,
  useFilterValues,
  useStableColumns,
  useTable,
} from 'waldur-table';
import { Badge } from 'waldur-ui';

import { Due, PhaseBadge } from '../columns';
import { InternalLink, PAGE_TITLES, PortalLink } from '../components';
import { DASH, resourceStateBadge } from '../format';
import { providerResourceUrl } from '../links';
import { Provider } from '../providers';
import {
  useOfferingComponents,
  useRequestedOfferings,
  useTeamSlots,
} from '../queries';
import { proposalHref } from '../router';

/** The proposal page's section with the team's contributions. */
const TEAM_WORK_SECTION = 'team-work';

/** What still ends: a terminated resource has no end left to watch. */
const LIVE_STATES: ResourceState[] = ['Creating', 'OK', 'Erred', 'Updating'];

const FIELDS = [
  'uuid',
  'name',
  'state',
  'offering_uuid',
  'offering_name',
  'project_start_date',
  'resource_effective_end_date',
  'award',
] as const;

interface NamedOption {
  uuid: string;
  name: string;
}

export interface AllocationFilters {
  call?: NamedOption | null;
  offering?: NamedOption | null;
  ending?: { value: number; label: string } | null;
}

/** The list's query for what the filters hold. */
export const getAllocationsQuery = (
  providerUuid: string,
  filters: AllocationFilters | undefined,
  today: DateTime = DateTime.local(),
) => ({
  provider_uuid: providerUuid,
  from_award: true,
  field: [...FIELDS],
  // Newest first, until a column header is clicked.
  o: '-created',
  ...(filters?.call ? { award_call_uuid: filters.call.uuid } : {}),
  ...(filters?.offering ? { offering_uuid: filters.offering.uuid } : {}),
  ...(filters?.ending
    ? {
        effective_end_date_before: today
          .plus({ days: filters.ending.value })
          .toISODate(),
        state: LIVE_STATES,
      }
    : {}),
});

/**
 * The team's open slots of extensions and closings that are about this
 * resource: on its proposal, for the offering it was awarded on.
 */
export const getPostAwardSlots = (
  resource: Pick<Resource, 'award'>,
  slots: OfferingTeamSlot[] | undefined,
) =>
  (slots ?? []).filter(
    (slot) =>
      slot.phase !== 'evaluation' &&
      slot.proposal_uuid === resource.award?.proposal_uuid &&
      slot.requested_offering_uuid === resource.award.requested_offering_uuid,
  );

/**
 * What the award still asks: the team's own open tasks, or else the
 * extension or final report that is with somebody else for now. A link only
 * for who may open the proposal: a provider's owner sees the team's work, not
 * the proposal.
 */
const PostAwardCell = ({
  resource,
  slots,
}: {
  resource: Resource;
  slots?: OfferingTeamSlot[];
}) => {
  const own = getPostAwardSlots(resource, slots);
  const linked = (label: ReactNode, section?: string) =>
    resource.award?.can_read ? (
      <InternalLink href={proposalHref(resource.award.proposal_uuid, section)}>
        {label}
      </InternalLink>
    ) : (
      <span>{label}</span>
    );
  if (own.length) {
    return (
      <div className="flex flex-col gap-1">
        {own.map((slot) => (
          <span
            key={slot.uuid}
            className="flex flex-wrap items-center gap-x-2 gap-y-1"
          >
            {linked(slot.step_name, TEAM_WORK_SECTION)}
            <PhaseBadge phase={slot.phase} />
            <Due at={slot.due_at} overdue={slot.overdue} />
          </span>
        ))}
      </div>
    );
  }
  const phase = resource.award?.open_run_phase;
  if (!phase) {
    return <>{DASH}</>;
  }
  return linked(
    phase === 'closing'
      ? translate('Final report open')
      : translate('Extension requested'),
  );
};

/**
 * A cell's main line with its context under it: a column for each would push
 * the dates and the open work past the edge of the table.
 */
const Stacked = ({
  children,
  below,
}: {
  children: ReactNode;
  below?: ReactNode;
}) => (
  <div className="flex min-w-0 flex-col gap-0.5 py-2">
    <span>{children}</span>
    {below ? (
      <span className="flex flex-col text-xs text-tertiary">{below}</span>
    ) : null}
  </div>
);

/** The state, and for one held until its project starts, until when. */
const AllocationState = ({ resource }: { resource: Resource }) => {
  const badge = resourceStateBadge(resource.state);
  const start = resource.project_start_date;
  const waits =
    resource.state === 'Creating' &&
    start &&
    parseCalendarDate(start) > DateTime.local().startOf('day');
  return (
    <Stacked
      below={
        waits
          ? translate('Waits for the project to start on {date}', {
              date: formatDate(start),
            })
          : null
      }
    >
      <Badge variant={badge.variant} shape="pill">
        {badge.label}
      </Badge>
    </Stacked>
  );
};

const AwardedAmounts = ({ resource }: { resource: Resource }) => {
  const { data: components } = useOfferingComponents(resource.offering_uuid);
  return resource.award ? (
    <div className="py-2">
      <OrderAwardLimits award={resource.award} components={components} />
    </div>
  ) : (
    <>{DASH}</>
  );
};

const getColumns = (
  providerUuid: string,
  slots: OfferingTeamSlot[] | undefined,
): Column<Resource>[] => [
  {
    id: 'proposal',
    width: '22%',
    ellipsis: false,
    title: translate('Awarded proposal'),
    render: ({ row }) => (
      <Stacked
        below={[row.award?.call_name, row.award?.round_name]
          .filter(Boolean)
          .map((name) => (
            <span key={name}>{name}</span>
          ))}
      >
        {row.award?.can_read ? (
          <InternalLink href={proposalHref(row.award.proposal_uuid)}>
            {row.award.proposal_name}
          </InternalLink>
        ) : (
          (row.award?.proposal_name ?? DASH)
        )}
      </Stacked>
    ),
  },
  {
    id: 'resource',
    width: '19%',
    ellipsis: false,
    orderField: 'name',
    title: translate('Resource'),
    render: ({ row }) => (
      <Stacked below={row.name ? row.offering_name : null}>
        <PortalLink href={providerResourceUrl(providerUuid, row.uuid)}>
          {row.name || row.offering_name}
        </PortalLink>
      </Stacked>
    ),
  },
  {
    id: 'state',
    width: '13%',
    ellipsis: false,
    orderField: 'state',
    title: translate('State'),
    render: ({ row }) => <AllocationState resource={row} />,
  },
  {
    id: 'limits',
    width: '20%',
    ellipsis: false,
    title: translate('Awarded'),
    render: ({ row }) => <AwardedAmounts resource={row} />,
  },
  {
    id: 'ends',
    width: '11%',
    ellipsis: false,
    title: translate('Ends'),
    render: ({ row }) => (
      <Stacked
        below={
          row.project_start_date
            ? translate('From {date}', {
                date: formatDate(row.project_start_date),
              })
            : null
        }
      >
        {row.resource_effective_end_date
          ? formatDate(row.resource_effective_end_date)
          : DASH}
      </Stacked>
    ),
  },
  {
    id: 'post_award',
    width: '15%',
    ellipsis: false,
    title: translate('After the award'),
    render: ({ row }) => <PostAwardCell resource={row} slots={slots} />,
  },
];

const byName = (a: NamedOption, b: NamedOption) => a.name.localeCompare(b.name);

const uniqueOptions = (options: NamedOption[]) =>
  [...new Map(options.map((option) => [option.uuid, option])).values()].sort(
    byName,
  );

const optionLabel = (option: NamedOption) => option.name;
const optionValue = (option: NamedOption) => option.uuid;

/** Calls and offerings to pick from: those the provider takes part with. */
const AllocationsFilter = ({ providerUuid }: { providerUuid: string }) => {
  const { data } = useRequestedOfferings(providerUuid, ['accepted']);
  const calls = useMemo(
    () =>
      uniqueOptions(
        (data ?? []).map((row) => ({
          uuid: row.call_uuid,
          name: row.call_name,
        })),
      ),
    [data],
  );
  const offerings = useMemo(
    () =>
      uniqueOptions(
        (data ?? []).map((row) => ({
          uuid: row.offering_uuid,
          name: row.offering_name,
        })),
      ),
    [data],
  );
  const endings = useMemo(
    () =>
      [30, 60, 90].map((days) => ({
        value: days,
        label: translate('Within {days} days', { days }),
      })),
    [],
  );
  return (
    <>
      <SelectFilter
        title={translate('Call')}
        name="call"
        options={calls}
        getOptionLabel={optionLabel}
        getOptionValue={optionValue}
        badgeValue={(value) => value?.name}
        isClearable
      />
      <SelectFilter
        title={translate('Offering')}
        name="offering"
        options={offerings}
        getOptionLabel={optionLabel}
        getOptionValue={optionValue}
        badgeValue={(value) => value?.name}
        isClearable
      />
      <SelectFilter
        title={translate('Ending')}
        name="ending"
        options={endings}
        badgeValue={(value) => value?.label}
        isClearable
      />
    </>
  );
};

const fetchResources = createFetcher(marketplaceProviderResourcesList);

const AllocationsTable = ({ providerUuid }: { providerUuid: string }) => {
  // One table per provider: a filter on one's offering means nothing to
  // another's.
  const table = `provider-calls-allocations-${providerUuid}`;
  const filters = useFilterValues(table) as AllocationFilters | undefined;
  const filter = useMemo(
    () => getAllocationsQuery(providerUuid, filters),
    [providerUuid, filters],
  );
  const tableProps = useTable<Resource>({
    table,
    fetchData: fetchResources,
    filter,
    queryField: 'query',
  });
  // The list Technical assessments shows, already loaded for the sidebar.
  const slots = useTeamSlots(providerUuid);
  return (
    <Table
      {...tableProps}
      columns={useStableColumns(getColumns(providerUuid, slots.data))}
      filters={<AllocationsFilter providerUuid={providerUuid} />}
      // The page header names the list; the bar holds the search.
      hideTitle
      hasQuery
      emptyMessage={translate(
        'No awarded allocations. An award appears here once its order is approved.',
      )}
    />
  );
};

/**
 * What the provider delivers for awards, one row per resource, with the
 * extension or final report open on its proposal. An order still waiting for
 * an answer, or refused, is on Awards to provision.
 */
export const AllocationsPage = ({ provider }: { provider?: Provider }) => (
  <Page>
    <PageHeader
      title={PAGE_TITLES.allocations()}
      description={translate(
        'The resources you deliver for awarded proposals, when they start and end, and the extension assessments and final reports that come with them.',
      )}
    />
    {provider ? <AllocationsTable providerUuid={provider.uuid} /> : null}
  </Page>
);
