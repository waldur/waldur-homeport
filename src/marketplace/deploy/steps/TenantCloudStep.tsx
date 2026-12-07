import { CloudIcon } from '@phosphor-icons/react';
import { QueryFunction, useInfiniteQuery } from '@tanstack/react-query';
import { debounce } from 'es-toolkit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Field, useForm } from 'react-final-form';
import {
  marketplacePublicOfferingsList,
  PublicOfferingDetails,
} from 'waldur-js-client';

import { Badge, BaseButton, RadioGroup, StepCard } from 'waldur-ui';

import { fetchResultCount, parseNextPage } from '@/core/api';
import { UI_STALE_TIME } from '@/core/constants';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { FilterBox } from '@/form/FilterBox';
import { translate } from '@/i18n';
import { OfferingLink } from '@/marketplace/links/OfferingLink';
import { NoResult } from '@/navigation/header/search/NoResult';
import { INSTANCE_TYPE } from '@/openstack/constants';
import { Quota } from '@/openstack/types';
import { QuotaUsageBarChart } from '@/quotas/QuotaUsageBarChart';

import { isAggregateOffering } from '../aggregateOffering';
import { useOrderFormData } from '../selectors';
import { FormStepProps } from '../types';

import { useClearOfferingDependents } from './useClearOfferingDependents';

// A project rarely has more tenants of one cloud than fit on one page; past
// that the step searches and pages on the server.
const PAGE_SIZE = 8;

// What a VM or a volume draws on, in the order the tenant's quotas show it.
const QUOTAS_BY_TYPE: Record<string, string[]> = {
  [INSTANCE_TYPE]: ['vcpu', 'ram', 'storage'],
};
const DEFAULT_QUOTAS = ['storage'];

interface TenantPage {
  data: PublicOfferingDetails[];
  nextPage?: number;
  total: number;
}

const loadTenants: QueryFunction<TenantPage> = async (context) => {
  const meta = context.meta as Record<string, string>;
  if (!meta.project_uuid) {
    return { data: [], nextPage: null, total: 0 };
  }
  const response = await marketplacePublicOfferingsList({
    query: {
      page: context.pageParam as number,
      page_size: PAGE_SIZE,
      // The project's own offerings of the cloud the entry stands for.
      // project_uuid alone also matches every shared offering of the type.
      project_uuid: meta.project_uuid,
      parent_uuid: meta.parent_uuid,
      type: [meta.type],
      shared: false,
      // A tenant's offering is named after it, "… in <tenant>".
      name: meta.search || undefined,
      o: ['name'],
    },
    signal: context.signal,
  });
  return {
    data: response.data,
    nextPage: parseNextPage(response),
    total: fetchResultCount(response),
  };
};

const getTenantName = (offering: PublicOfferingDetails) =>
  offering.scope_name || offering.name;

const isTenantUsable = (offering: PublicOfferingDetails) =>
  !offering.scope_state || offering.scope_state === 'OK';

const TenantQuotas = ({ offering }: { offering: PublicOfferingDetails }) => {
  const names = QUOTAS_BY_TYPE[offering.type] || DEFAULT_QUOTAS;
  const quotas = names
    .map((name) =>
      (offering.quotas as Quota[] | undefined)?.find((q) => q.name === name),
    )
    .filter(Boolean);
  if (!quotas.length) return null;
  return (
    // Fixed-width meters, so they line up from one tenant to the next.
    <div className="flex flex-wrap gap-x-6 gap-y-2 mt-2 text-xs">
      <QuotaUsageBarChart quotas={quotas} className="w-52 shrink-0" />
    </div>
  );
};

const TenantLabel = ({ offering }: { offering: PublicOfferingDetails }) => (
  <span className="flex items-center gap-2">
    <span className="font-medium">{getTenantName(offering)}</span>
    {!isTenantUsable(offering) && (
      <Badge variant="danger" shape="pill" tone="outline">
        {offering.scope_state}
      </Badge>
    )}
  </span>
);

const NoTenantInProject = ({
  aggregate,
}: {
  aggregate: Pick<PublicOfferingDetails, 'parent_uuid' | 'parent_name'>;
}) => (
  <NoResult
    title={translate('This project has no private cloud in {cloud}.', {
      cloud: aggregate.parent_name,
    })}
    message={translate(
      'Order a private cloud first, or choose a project that already has one.',
    )}
    icon={<CloudIcon weight="bold" size={24} />}
    actions={
      <OfferingLink
        offering_uuid={aggregate.parent_uuid}
        buttonVariant="primary"
      >
        {translate('Order a private cloud')}
      </OfferingLink>
    }
  />
);

/**
 * The Cloud region step of an order opened from an aggregate: one VM or
 * volume entry standing for every tenant of a cloud. The user picks the
 * tenant here, and the order goes to that tenant's own offering.
 *
 * With one tenant in the project there is nothing to choose, so it is taken.
 * With more, none is preselected: putting a VM in a tenant the user did not
 * pick is worse than asking.
 */
export const TenantCloudStep = ({
  aggregate,
  ...props
}: FormStepProps & { aggregate: FormStepProps['offering'] }) => {
  const form = useForm();
  const clearDependents = useClearOfferingDependents();
  const { project } = useOrderFormData();
  const [search, setSearch] = useState('');

  const applySearch = useMemo(
    () => debounce((value: string) => setSearch(value.trim()), 500),
    [],
  );
  useEffect(() => () => applySearch.cancel(), [applySearch]);

  const query = useInfiniteQuery({
    queryKey: [
      'deploy-tenants',
      project?.uuid,
      props.params?.type,
      aggregate.parent_uuid,
      search,
    ],
    queryFn: loadTenants,
    initialPageParam: 1,
    getNextPageParam: (lastPage) => lastPage.nextPage,
    staleTime: UI_STALE_TIME,
    enabled: Boolean(project?.uuid),
    meta: {
      project_uuid: project?.uuid,
      parent_uuid: aggregate.parent_uuid,
      type: props.params?.type,
      search,
    },
  });

  const tenants = useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data],
  );
  const total = query.data?.pages[0]?.total ?? 0;

  const select = useCallback(
    (offering: FormStepProps['offering'] | PublicOfferingDetails) => {
      form.change('offering', offering);
      clearDependents(offering);
    },
    [form, clearDependents],
  );

  // A tenant chosen in one project is not one of the next project's.
  const projectUuid = useRef(project?.uuid);
  useEffect(() => {
    if (projectUuid.current === project?.uuid) return;
    projectUuid.current = project?.uuid;
    if (!isAggregateOffering(form.getState().values.offering)) {
      select(aggregate);
    }
  }, [project?.uuid, aggregate, form, select]);

  // One usable tenant in the project: nothing to choose. One that cannot take
  // new resources is never chosen for the user.
  useEffect(() => {
    if (search || total !== 1 || tenants.length !== 1) return;
    if (!isTenantUsable(tenants[0])) return;
    if (form.getState().values.offering?.uuid !== tenants[0].uuid) {
      select(tenants[0]);
    }
  }, [search, total, tenants, form, select]);

  const options = useMemo(
    () =>
      tenants.map((offering) => ({
        value: offering.uuid,
        label: <TenantLabel offering={offering} />,
        description: <TenantQuotas offering={offering} />,
        disabled: !isTenantUsable(offering),
        tooltip: isTenantUsable(offering)
          ? undefined
          : translate('This private cloud cannot take new resources.'),
      })),
    [tenants],
  );

  const onlyTenant = !search && total === 1 ? tenants[0] : null;
  const showSearch = Boolean(search) || total > PAGE_SIZE;

  return (
    <StepCard
      title={props.title || translate('Cloud region')}
      id={props.id}
      disabled={props.disabled}
      disabledReason={props.disabledReason}
      actions={
        showSearch ? (
          <div className="ms-auto">
            <FilterBox
              type="search"
              placeholder={translate('Search private clouds')}
              onChange={(e) => applySearch(e.target.value)}
            />
          </div>
        ) : null
      }
    >
      {/* The deploy form refuses the entry itself (getOfferingChoiceError). */}
      <Field name="offering">
        {({ input }) =>
          !project?.uuid ? (
            <p className="mb-0 text-secondary">
              {translate(
                'Choose a project to see its private clouds in {cloud}.',
                {
                  cloud: aggregate.parent_name,
                },
              )}
            </p>
          ) : query.status === 'pending' ? (
            <LoadingSpinner />
          ) : query.status === 'error' ? (
            <LoadingErred loadData={query.refetch} />
          ) : total === 0 && !search ? (
            <NoTenantInProject aggregate={aggregate} />
          ) : onlyTenant ? (
            <div>
              <p className="mb-0 text-secondary">
                {isTenantUsable(onlyTenant)
                  ? translate(
                      'Created in the project’s only private cloud in {cloud}:',
                      {
                        cloud: aggregate.parent_name,
                      },
                    )
                  : translate(
                      'The project’s only private cloud in {cloud} cannot take new resources:',
                      { cloud: aggregate.parent_name },
                    )}
              </p>
              <div className="mt-2">
                <TenantLabel offering={onlyTenant} />
                <TenantQuotas offering={onlyTenant} />
              </div>
            </div>
          ) : (
            <>
              <RadioGroup
                aria-label={translate('Private cloud')}
                description={
                  search
                    ? undefined
                    : translate(
                        'This project has {count} private clouds in {cloud}.',
                        {
                          count: total,
                          cloud: aggregate.parent_name,
                        },
                      )
                }
                options={options}
                value={
                  input.value && !isAggregateOffering(input.value)
                    ? input.value.uuid
                    : null
                }
                onValueChange={(uuid) => {
                  const offering = tenants.find((t) => t.uuid === uuid);
                  if (offering) select(offering);
                }}
                onBlur={input.onBlur}
              />
              {search && tenants.length === 0 && (
                <p className="mt-3 mb-0 text-secondary">
                  {translate('No private cloud matches “{search}”.', {
                    search,
                  })}
                </p>
              )}
              {query.hasNextPage && (
                <div className="mt-3 text-center">
                  <BaseButton
                    onClick={() => query.fetchNextPage()}
                    disabled={query.isFetchingNextPage}
                    disabledReason={
                      query.isFetchingNextPage
                        ? translate('Loading more...')
                        : undefined
                    }
                    variant="text-primary"
                    label={translate('Show {count} more', {
                      count: Math.min(PAGE_SIZE, total - tenants.length),
                    })}
                  />
                </div>
              )}
            </>
          )
        }
      </Field>
    </StepCard>
  );
};
