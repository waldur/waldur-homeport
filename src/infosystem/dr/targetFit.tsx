import { useQuery } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import {
  DrPreflight,
  DrPreflightRow,
  infosystemEnvironmentsDrManifestRetrieve,
  infosystemEnvironmentsDrPreflightRetrieve,
} from 'waldur-js-client';

import { AlertItem, AlertItemVariant, BaseButton, FormText } from 'waldur-ui';

import { translate } from '@/i18n';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';

import { DR_QUERY_KEY } from './labels';

/** What a restore target can honor of the manifest, field by field. */
export const usePreflight = (
  infosystemUuid: string,
  profile?: string,
  enabled = true,
) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'preflight', infosystemUuid, profile],
    enabled,
    queryFn: () =>
      infosystemEnvironmentsDrPreflightRetrieve({
        path: { uuid: infosystemUuid },
        ...(profile ? { query: { profile_uuid: profile } } : {}),
      } as any).then((response) => response.data as DrPreflight),
  });

/** The manifest a backup would freeze now, for its errors. */
const useManifestErrors = (infosystemUuid: string, enabled = true) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'manifest', infosystemUuid],
    enabled,
    // The whole response, as the manifest dialog caches it under this key.
    queryFn: () =>
      infosystemEnvironmentsDrManifestRetrieve({
        path: { uuid: infosystemUuid },
      }).then((response) => response.data),
    select: (data) => data?.errors || [],
  });

/** The manifest's own errors: no backup can freeze it as it is. */
export const ManifestErrors: FC<{ errors: string[] }> = ({ errors }) => (
  <AlertItem
    variant="error"
    type="floating"
    className="bg-primary"
    data-testid="dr-manifest-errors"
    title={translate('The infosystem cannot be backed up as it is:')}
    body={errors.join(' ')}
  />
);

/** Gravest first; a faithful field is no finding. */
const SUPPORT_ORDER = ['unsupported', 'dropped', 'degraded', 'unknown'];

const SUPPORT_VARIANT: Record<string, AlertItemVariant> = {
  unsupported: 'error',
  dropped: 'warning',
  degraded: 'info',
  unknown: 'info',
};

export interface PreflightGroup {
  area: string;
  support: string;
  variant: AlertItemVariant;
  rows: DrPreflightRow[];
  /** The reason most of its fields give. */
  why: string;
}

/** The most common of the values, the first of them on a tie. */
const mostCommon = (values: string[]) => {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  let best = '';
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
};

/**
 * The fields a target does not restore as they are, one group per area and
 * support, the gravest first: a field each would bury the few that matter.
 */
export const groupPreflight = (rows: DrPreflightRow[]): PreflightGroup[] => {
  const groups = new Map<string, PreflightGroup>();
  for (const row of rows) {
    if (!SUPPORT_ORDER.includes(row.support)) continue;
    const key = `${row.area}\u0000${row.support}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        area: row.area,
        support: row.support,
        variant: SUPPORT_VARIANT[row.support],
        rows: [],
        why: '',
      };
      groups.set(key, group);
    }
    group.rows.push(row);
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      why: mostCommon(group.rows.map((row) => row.why).filter(Boolean)),
    }))
    .sort(
      (a, b) =>
        SUPPORT_ORDER.indexOf(a.support) - SUPPORT_ORDER.indexOf(b.support) ||
        a.area.localeCompare(b.area),
    );
};

/** Whether the target cannot restore part of the system at all. */
export const isBlocked = (preflight?: DrPreflight) =>
  Boolean(preflight?.rows?.some((row) => row.support === 'unsupported'));

/** `disks` as `Disks`, `security_groups` as `Security groups`. */
const areaLabel = (area: string) => {
  const text = area.replace(/[-_]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** "Disks: 44 fields restored differently on rhosp17" */
export const describeGroup = (group: PreflightGroup, target: string) => {
  const area = areaLabel(group.area);
  const count = group.rows.length;
  const one = count === 1;
  switch (group.support) {
    case 'unsupported':
      return one
        ? translate('{area}: 1 field cannot be restored on {target}', {
            area,
            target,
          })
        : translate('{area}: {count} fields cannot be restored on {target}', {
            area,
            count,
            target,
          });
    case 'dropped':
      return one
        ? translate('{area}: 1 field is dropped on {target}', { area, target })
        : translate('{area}: {count} fields are dropped on {target}', {
            area,
            count,
            target,
          });
    case 'degraded':
      return one
        ? translate('{area}: 1 field restored differently on {target}', {
            area,
            target,
          })
        : translate('{area}: {count} fields restored differently on {target}', {
            area,
            count,
            target,
          });
    default:
      return one
        ? translate('{area}: {target} says nothing about 1 field', {
            area,
            target,
          })
        : translate('{area}: {target} says nothing about {count} fields', {
            area,
            count,
            target,
          });
  }
};

const FIELD_COLUMNS: Column<DrPreflightRow>[] = [
  { title: translate('Field'), render: ({ row }) => <>{row.item}</> },
  { title: translate('Why'), render: ({ row }) => <>{row.why}</> },
];

/** A group's fields, behind a disclosure: few people need every one. */
const GroupFields: FC<{ group: PreflightGroup }> = ({ group }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <BaseButton
        variant="text-primary"
        size="sm"
        className="self-start"
        label={open ? translate('Hide fields') : translate('Show fields')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div
          className="max-h-64 overflow-auto"
          data-testid="dr-target-fit-fields"
        >
          <SimpleTable<DrPreflightRow>
            rows={group.rows}
            columns={FIELD_COLUMNS}
            rowKey="item"
          />
        </div>
      )}
    </div>
  );
};

/**
 * How well the restore target reproduces the system, in groups by area and
 * support, and the claims of the target nothing has verified yet; the
 * manifest's own errors come first. Shown where an operation is planned.
 */
export const TargetFit: FC<{
  infosystemUuid: string;
  /** The profile whose target is shown; the policy's first by default. */
  profile?: string;
}> = ({ infosystemUuid, profile }) => (
  <TargetFitDetails fit={useTargetFit(infosystemUuid, profile)} />
);

/** What the target fit says, grouped, with the manifest's own errors. */
export interface TargetFitData {
  groups: PreflightGroup[];
  unverified: number;
  target: string;
  manifestErrors: string[];
}

/** The target fit of a profile, and the manifest errors, ready to show. */
export const useTargetFit = (
  infosystemUuid: string,
  profile?: string,
  enabled = true,
): TargetFitData => {
  const preflight = usePreflight(infosystemUuid, profile, enabled);
  const manifestErrors = useManifestErrors(infosystemUuid, enabled);
  const groups = useMemo(
    () => groupPreflight(preflight.data?.rows || []),
    [preflight.data],
  );
  return {
    groups,
    unverified: preflight.data?.unverified || 0,
    target: preflight.data?.target || translate('the target'),
    manifestErrors: manifestErrors.data || [],
  };
};

/** The target fit in full: the manifest errors, the groups, the claims. */
export const TargetFitDetails: FC<{
  fit: TargetFitData;
  /** Shown by the caller under a heading of its own. */
  hideManifestErrors?: boolean;
}> = ({ fit, hideManifestErrors }) => {
  const { groups, unverified, target, manifestErrors } = fit;
  const showManifest = !hideManifestErrors && manifestErrors.length > 0;
  if (!showManifest && !groups.length && !unverified) {
    return null;
  }
  return (
    <div className="mb-5 flex flex-col gap-2" data-testid="dr-target-fit">
      {showManifest && <ManifestErrors errors={manifestErrors} />}
      {groups.length > 0 && (
        <FormText>
          {translate(
            'How well the restore target reproduces the system: fields it restores as they are are not listed.',
          )}
        </FormText>
      )}
      {groups.map((group) => (
        <AlertItem
          key={`${group.area}-${group.support}`}
          variant={group.variant}
          type="floating"
          className="bg-primary"
          data-testid="dr-target-fit-group"
          data-support={group.support}
          title={describeGroup(group, target)}
          body={
            <div className="flex flex-col gap-1">
              {group.why && <span>{group.why}</span>}
              <GroupFields group={group} />
            </div>
          }
        />
      ))}
      {unverified > 0 && (
        <AlertItem
          variant="info"
          type="floating"
          className="bg-primary"
          data-testid="dr-target-fit-unverified"
          title={
            unverified === 1
              ? translate(
                  '1 claim of {target} is declared but not yet verified by a validation run.',
                  { target },
                )
              : translate(
                  '{count} claims of {target} are declared but not yet verified by a validation run.',
                  { count: unverified, target },
                )
          }
        />
      )}
    </div>
  );
};
