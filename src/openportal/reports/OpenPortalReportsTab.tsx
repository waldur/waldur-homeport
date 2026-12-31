/**
 * Project-level OpenPortal usage report tab.
 *
 * Fetches usage and storage reports for the current project and renders them
 * using UsageReportVis / StorageReportVis.
 */

import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import {
  CachedProjectStorageReport as StorageReportApiItem,
  CachedProjectUsageReport as UsageReportApiItem,
} from 'waldur-js-client';

import {
  BaseButton,
  NativeSelect,
  Card,
  CardContent,
  CardHeader,
} from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { NoResult } from '@/navigation/header/search/NoResult';
import { useProject } from '@/workspace/hooks';

import {
  fetchUsageReports,
  fetchStorageReports,
  fetchOfferingMapping,
  fetchUserMapping,
} from './api';
import {
  getCached,
  setCached,
  clearCached,
  clearMappingCache,
  getCacheAge,
  formatCacheAge,
  TTL,
} from './localStorageCache';
import { ProjectStorageReport } from './ProjectStorageReport';
import { ProjectUsageReport } from './ProjectUsageReport';
import { StorageReportVis } from './StorageReportVis';
import { splitUsageReports } from './unreadableReports';
import { UnreadableReportsNotice } from './UnreadableReportsNotice';
import { NameMaps } from './usageChartOptions';
import { UsageReportVis } from './UsageReportVis';

const MAX_USER_MAPPINGS = 100;

/** Module-level so the fallback keeps a stable identity across renders. */
const EMPTY_NAME_MAPS: NameMaps = {};

/** Group reports by "year-month" so the user can select a specific month */
const groupByMonth = <T extends { year: number; month: number }>(
  items: T[],
): Record<string, T[]> => {
  const groups: Record<string, T[]> = {};
  for (const item of items) {
    const key = `${item.year}-${String(item.month).padStart(2, '0')}`;
    groups[key] = [...(groups[key] ?? []), item];
  }
  return groups;
};

export const OpenPortalReportsTab: FC = () => {
  const project = useProject();

  const {
    data: loadedUsageReports,
    isLoading: usageLoading,
    error: usageError,
    refetch: refetchUsage,
  } = useQuery({
    queryKey: ['openportal-usage-reports', project?.uuid],
    queryFn: async () => {
      const cacheKey = `project-usage-${project!.uuid}`;
      const cached = getCached<UsageReportApiItem[]>(cacheKey, TTL.REPORTS);
      if (cached) return cached.map(ProjectUsageReport.fromApiResponse);
      const reports = await fetchUsageReports({ project_uuid: project!.uuid });
      setCached(
        cacheKey,
        reports.map((r) => r.apiItem),
      );
      return reports;
    },
    enabled: !!project,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });

  const {
    data: storageReports,
    isLoading: storageLoading,
    error: storageError,
    refetch: refetchStorage,
  } = useQuery({
    queryKey: ['openportal-storage-reports', project?.uuid],
    queryFn: async () => {
      const cacheKey = `project-storage-${project!.uuid}`;
      const cached = getCached<StorageReportApiItem[]>(cacheKey, TTL.REPORTS);
      if (cached) return cached.map(ProjectStorageReport.fromApiResponse);
      const reports = await fetchStorageReports({
        project_uuid: project!.uuid,
      });
      setCached(
        cacheKey,
        reports.map((r) => r.apiItem),
      );
      return reports;
    },
    enabled: !!project,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });

  const { readable: usageReports, unreadable: unreadableUsage } = useMemo(
    () => splitUsageReports(loadedUsageReports ?? []),
    [loadedUsageReports],
  );

  const hasReports = !!(loadedUsageReports || storageReports);

  // ── Fetch name mappings once reports are available ───────────────────────
  const {
    data: nameMaps,
    isPending: mappingsPending,
    error: mappingsError,
  } = useQuery<NameMaps>({
    queryKey: ['openportal-project-mappings', project?.uuid],
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    // Names are decoration and a failure falls back to identifiers, so one
    // retry is enough before the charts are shown without them.
    retry: 1,
    queryFn: async () => {
      const usage = usageReports;
      const storage = storageReports ?? [];
      const offeringIds = [
        ...new Set<string>([
          ...usage.map((r) => r.resource),
          ...storage.map((r) => r.resource),
        ]),
      ];
      const allUserIds = [
        ...new Set<string>(usage.flatMap((r) => Object.keys(r.users))),
      ];
      const usageByUid: Record<string, number> = {};
      for (const r of usage) {
        for (const [uid, localName] of Object.entries(r.users)) {
          usageByUid[uid] = (usageByUid[uid] ?? 0) + r.amountForUser(localName);
        }
      }
      const userIds = allUserIds
        .filter((uid) => (usageByUid[uid] ?? 0) > 0)
        .sort((a, b) => (usageByUid[b] ?? 0) - (usageByUid[a] ?? 0))
        .slice(0, MAX_USER_MAPPINGS);
      const offerings = await fetchOfferingMapping(offeringIds);
      const users = await fetchUserMapping(userIds);
      // Both mapping endpoints answer with null for an identifier they
      // cannot resolve rather than omitting it, so the nulls have to be
      // dropped before reading .name off the values. Skipping this filter is
      // what used to throw here and, because a rejected query leaves nameMaps
      // undefined, silently blanked the whole report.
      const maps = {
        offering: Object.fromEntries(
          Object.entries(offerings)
            .filter(([, v]) => v != null)
            .map(([k, v]) => [k, v.name]),
        ),
        user: Object.fromEntries(
          Object.entries(users)
            .filter(([, v]) => v != null)
            .map(([k, v]) => [k, v.full_name]),
        ),
      } as NameMaps;
      return maps;
    },
    enabled: hasReports,
  });

  // Collect distinct resources across both report types
  const allResources = [
    ...new Set([
      ...usageReports.map((r) => r.resource),
      ...(storageReports ?? []).map((r) => r.resource),
    ]),
  ].sort();

  const [selectedResource, setSelectedResource] = useState<string>('');
  const activeResource = allResources.includes(selectedResource)
    ? selectedResource
    : (allResources[0] ?? '');

  const usageForResource = usageReports.filter(
    (r) => r.resource === activeResource,
  );
  const storageForResource = (storageReports ?? []).filter(
    (r) => r.resource === activeResource,
  );

  const usageByMonth = groupByMonth(usageForResource);
  const storageByMonth = groupByMonth(storageForResource);
  const allMonths = [
    ...new Set([...Object.keys(usageByMonth), ...Object.keys(storageByMonth)]),
  ]
    .sort()
    .reverse();

  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const activeMonth = selectedMonth;

  const activeUsage: ProjectUsageReport[] =
    activeMonth === 'all'
      ? usageForResource
      : (usageByMonth[activeMonth] ?? []);
  const activeStorage: ProjectStorageReport[] =
    activeMonth === 'all'
      ? storageForResource
      : (storageByMonth[activeMonth] ?? []);

  // Identifier names are decoration; the charts read fine against raw
  // identifiers. So a failed lookup falls back to empty maps instead of
  // withholding the report, while a lookup still in flight keeps the charts
  // back for the moment it takes, to avoid a flash of raw identifiers.
  const effectiveNameMaps: NameMaps | undefined = mappingsError
    ? EMPTY_NAME_MAPS
    : nameMaps;

  const isLoading =
    usageLoading ||
    storageLoading ||
    (hasReports && mappingsPending && !mappingsError);

  const reportsCacheAge =
    !isLoading && project ? getCacheAge(`project-usage-${project.uuid}`) : null;

  return (
    <Card bordered>
      <CardHeader className="border-b border-b-secondary">
        <div className="flex items-center gap-2.5 flex-wrap w-full">
          <div className="flex items-center me-1.5">
            <span className="h3 mb-0">{translate('Usage Report')}</span>
            <BaseButton
              iconNode={<ArrowsClockwiseIcon weight="bold" />}
              tooltip={translate('Refresh')}
              variant="text-secondary"
              onClick={() => {
                clearMappingCache();
                if (project) {
                  clearCached(
                    `project-usage-${project.uuid}`,
                    `project-storage-${project.uuid}`,
                  );
                }
                refetchUsage();
                refetchStorage();
              }}
              size="lg"
            />
          </div>

          {/* Resource / destination picker */}
          {allResources.length > 1 && (
            <NativeSelect
              size="lg"
              fit
              value={activeResource}
              onChange={(e) => {
                setSelectedResource(e.target.value);
                setSelectedMonth('all');
              }}
            >
              {allResources.map((r) => (
                <option key={r} value={r}>
                  {nameMaps?.offering?.[r] ?? r}
                </option>
              ))}
            </NativeSelect>
          )}

          {/* Month picker */}
          {allMonths.length > 0 && (
            <NativeSelect
              size="lg"
              fit
              value={activeMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            >
              <option value="all">{translate('All time')}</option>
              {allMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </NativeSelect>
          )}

          {reportsCacheAge && (
            <span className="text-quaternary small ms-auto">
              {translate('Cached {age}', {
                age: formatCacheAge(reportsCacheAge),
              })}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {isLoading && <LoadingSpinner />}

        {usageError && (
          <LoadingErred
            message={translate('Failed to load usage reports')}
            loadData={refetchUsage}
          />
        )}

        {storageError && (
          <LoadingErred
            message={translate('Failed to load storage reports')}
            loadData={refetchStorage}
          />
        )}

        {!isLoading &&
          !usageError &&
          !storageError &&
          allMonths.length === 0 &&
          unreadableUsage.length === 0 && (
            <NoResult
              title={translate('No usage reports yet')}
              message={translate(
                'No OpenPortal reports have been generated for this project.',
              )}
              noAction
            />
          )}

        <UnreadableReportsNotice reports={unreadableUsage} />

        {/* Names are optional, so this is a note rather than an error: the
            charts below are complete, they just label by raw identifier. */}
        {mappingsError && (
          <p className="text-tertiary text-sm mb-4">
            {translate(
              'Could not load offering and user names; showing identifiers instead.',
            )}
          </p>
        )}

        {/* Usage chart */}
        {activeUsage.length > 0 && effectiveNameMaps !== undefined && (
          <div className="mb-5">
            <h4 className="font-semibold mb-2.5">{translate('Usage')}</h4>
            <UsageReportVis
              reports={activeUsage}
              height="400px"
              nameMaps={effectiveNameMaps}
            />
          </div>
        )}

        {/* Storage chart */}
        {activeStorage.length > 0 && effectiveNameMaps !== undefined && (
          <div>
            <h4 className="font-semibold mb-2.5">{translate('Storage')}</h4>
            <StorageReportVis
              reports={activeStorage}
              height="360px"
              nameMaps={effectiveNameMaps}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
};
