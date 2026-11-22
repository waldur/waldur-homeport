import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  AnalysisComponent,
  Infosystem,
  infosystemsAnalysisRetrieve,
  infosystemsReevaluate,
} from 'waldur-js-client';

import {
  Badge,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
  StatCardGrid,
  Tooltip,
} from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useNotify } from '@/store/notify';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import { getScopeLabel } from '../components/bindingLabels';
import { DetailsHiddenNote } from '../components/DetailsHiddenNote';
import {
  ANALYSIS_QUERY_KEY,
  BOUND_RESOURCES_QUERY_KEY,
  INFOSYSTEM_QUERY_KEY,
} from '../hooks';
import {
  formatExpectedRange,
  getDriftDescription,
  getDriftLabel,
  getHiddenComponentsNote,
  getKindLabel,
  getRoleLabel,
} from '../utils';

const listOrDash = (items: string[]) =>
  items.length ? items.join(', ') : translate('None');

const DriftBadges: FC<{ drift: string[] }> = ({ drift }) =>
  drift.length ? (
    <div className="flex flex-wrap gap-1">
      {drift.map((code) => (
        <Tooltip key={code} label={getDriftDescription(code)}>
          <Badge variant={code === 'not_observed' ? 'neutral' : 'warning'}>
            {getDriftLabel(code)}
          </Badge>
        </Tooltip>
      ))}
    </div>
  ) : (
    <Badge variant="success">{translate('As expected')}</Badge>
  );

export const AnalysisTab: FC<{
  infosystem: Infosystem;
  canManage: boolean;
}> = ({ infosystem, canManage }) => {
  const queryClient = useQueryClient();
  const { showSuccess } = useNotify();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [ANALYSIS_QUERY_KEY, infosystem.uuid],
    queryFn: () =>
      infosystemsAnalysisRetrieve({ path: { uuid: infosystem.uuid } }).then(
        (response) => response.data,
      ),
  });

  const reevaluate = useManagedMutation({
    mutationFn: () =>
      infosystemsReevaluate({ path: { uuid: infosystem.uuid } }).then(
        (response) => response.data,
      ),
    errorMessage: translate('Unable to re-evaluate bindings.'),
    closeModal: false,
    onSuccess: (result) => {
      showSuccess(
        translate('Bindings re-evaluated: {bound} bound, {ended} ended.', {
          bound: result.bound,
          ended: result.ended,
        }),
      );
      queryClient.invalidateQueries({ queryKey: [INFOSYSTEM_QUERY_KEY] });
      queryClient.invalidateQueries({
        queryKey: [BOUND_RESOURCES_QUERY_KEY],
      });
      refetch();
    },
  });

  const columns = useMemo<Column<AnalysisComponent>[]>(
    () => [
      {
        title: translate('Component'),
        render: ({ row }) => (
          <div>
            <div className="font-medium">{row.name}</div>
            <div className="text-sm text-tertiary">
              {getRoleLabel(row.role)} · {getKindLabel(row.kind)}
            </div>
            {row.details_hidden && <DetailsHiddenNote />}
          </div>
        ),
      },
      {
        title: translate('Bound'),
        render: ({ row }) => {
          if (row.details_hidden) return renderFieldOrDash(null);
          const count = String(row.count);
          const range = formatExpectedRange(row.expected_min, row.expected_max);
          return range
            ? translate('{count} (expected {range})', { count, range })
            : count;
        },
      },
      {
        title: translate('Resources'),
        render: ({ row }) =>
          renderFieldOrDash(
            (row.live_bindings ?? [])
              .map((binding) =>
                binding.scope_kind || binding.scope_name
                  ? `${binding.resource_name} (${getScopeLabel(binding)})`
                  : binding.resource_name,
              )
              .join(', '),
          ),
      },
      {
        title: translate('Drift'),
        render: ({ row }) =>
          row.details_hidden ? (
            renderFieldOrDash(null)
          ) : (
            <DriftBadges drift={row.drift ?? []} />
          ),
      },
      {
        title: translate('Single point of failure'),
        render: ({ row }) =>
          row.details_hidden ? (
            renderFieldOrDash(null)
          ) : row.single_point_of_failure ? (
            <Badge variant="danger">{translate('Yes')}</Badge>
          ) : (
            translate('No')
          ),
      },
      {
        title: translate('Held elsewhere'),
        render: ({ row }) =>
          row.held_elsewhere?.length ? (
            <ul className="mb-0 ps-4 list-disc">
              {row.held_elsewhere.map((item) => (
                <li key={item.resource_uuid}>
                  {/* Null for an infosystem the user may not see. */}
                  {item.component_name && item.infosystem_name
                    ? translate(
                        '{resource} is bound to {component} of {infosystem}',
                        {
                          resource: item.resource_name,
                          component: item.component_name,
                          infosystem: item.infosystem_name,
                        },
                      )
                    : translate('{resource} is bound to another infosystem', {
                        resource: item.resource_name,
                      })}
                </li>
              ))}
            </ul>
          ) : (
            renderFieldOrDash(null)
          ),
      },
    ],
    [],
  );

  if (isLoading) return <LoadingSpinner />;
  if (isError || !data) return <LoadingErred loadData={refetch} />;

  // A project member's analysis leaves these components out of its findings.
  const hiddenNote = getHiddenComponentsNote(
    data.components.filter((component) => component.details_hidden).length,
  );

  return (
    <>
      <StatCardGrid
        stats={[
          {
            label: translate('Sites spanned'),
            value: data.sites.length,
            footer: data.components_without_site.length
              ? translate('{sites}. Without a known site: {components}', {
                  sites: listOrDash(data.sites),
                  components: data.components_without_site.join(', '),
                })
              : listOrDash(data.sites),
          },
          {
            label: translate('Single points of failure'),
            value: data.single_points_of_failure.length,
            tone: data.single_points_of_failure.length ? 'danger' : 'success',
            footer: listOrDash(data.single_points_of_failure),
          },
          {
            label: translate('Availability'),
            value:
              data.availability.status === 'unknown'
                ? translate('Unknown')
                : data.availability.status,
            footer: data.availability.missing_promises.length
              ? translate('No promise from: {offerings}', {
                  offerings: data.availability.missing_promises.join(', '),
                })
              : data.availability.reason,
          },
        ]}
      />
      <Card>
        <CardHeader>
          <CardTitle as="div" className="mb-0">
            {translate('Components')}
          </CardTitle>
          {canManage && (
            <CardToolbar>
              <BaseButton
                label={translate('Re-evaluate bindings')}
                iconNode={<ArrowsClockwiseIcon weight="bold" />}
                variant="tertiary"
                onClick={() => reevaluate.mutate(undefined)}
                disabled={reevaluate.isPending}
                disabledReason={
                  reevaluate.isPending
                    ? translate('Re-evaluation is running.')
                    : undefined
                }
              />
            </CardToolbar>
          )}
        </CardHeader>
        <CardContent>
          <SimpleTable<AnalysisComponent>
            columns={columns}
            rows={data.components}
            rowKey="uuid"
          />
          {hiddenNote && (
            <p className="text-sm text-tertiary mt-3 mb-0">{hiddenNote}</p>
          )}
          {data.availability.reason && (
            <p className="text-sm text-tertiary mt-3 mb-0">
              {data.availability.reason}
            </p>
          )}
        </CardContent>
      </Card>
    </>
  );
};
