import {
  ArrowsClockwiseIcon,
  CaretDownIcon,
  CaretUpIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import {
  AnalysisComponent,
  InfosystemEnvironment,
  infosystemEnvironmentsAnalysisRetrieve,
  infosystemEnvironmentsReevaluate,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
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
import { SharedFrom } from '../references';
import { formatVolumeChip } from '../topology/graph';
import {
  formatExpectedRange,
  getDriftDescription,
  getDriftLabel,
  getHiddenComponentsNote,
  getKindLabel,
  getRoleLabel,
} from '../utils';

import { AnalysisData, getAvailability } from './availability';
import { CalculationTable } from './CalculationTable';
import { HowItWorksButton } from './HowItWorksButton';
import { getResilienceStats } from './ResilienceStats';
import { FoldedAnalysisComponent, foldAnalysisRows } from './summary';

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

const formatBound = (component: AnalysisComponent) => {
  const count = String(component.count);
  const range = formatExpectedRange(
    component.expected_min,
    component.expected_max,
  );
  return range
    ? translate('{count} (expected {range})', { count, range })
    : count;
};

const formatBindings = (component: AnalysisComponent) =>
  (component.live_bindings ?? [])
    .map((binding) =>
      binding.scope_kind || binding.scope_name
        ? `${binding.resource_name} (${getScopeLabel(binding)})`
        : binding.resource_name,
    )
    .join(', ');

/** The volume components whose details the user sees. */
const shownVolumes = (row: FoldedAnalysisComponent) =>
  row.volumes.filter((volume) => !volume.details_hidden);

/** A machine's drift with its volumes': each finding once. */
const getFoldedDrift = (row: FoldedAnalysisComponent) => [
  ...new Set(
    [row, ...shownVolumes(row)].flatMap((component) => component.drift ?? []),
  ),
];

/** A machine is a single point of failure when it or its volumes are. */
const isFoldedSinglePoint = (row: FoldedAnalysisComponent) =>
  [row, ...shownVolumes(row)].some(
    (component) => component.single_point_of_failure,
  );

/**
 * "+ 4 volumes" under a machine's resources, opening the bindings of the
 * components holding its volumes: they are counted with the machine, not
 * listed as rows of their own.
 */
const VolumeDetails: FC<{ volumes: AnalysisComponent[] }> = ({ volumes }) => {
  const [open, setOpen] = useState(false);
  if (!volumes.length) return null;
  const count = volumes.some((volume) => volume.count === null)
    ? null
    : volumes.reduce((sum, volume) => sum + volume.count, 0);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="mt-1">
      <CollapsibleTrigger asChild>
        <BaseButton
          variant="text-primary"
          size="sm"
          className="px-0"
          label={formatVolumeChip(count)}
          iconNode={
            open ? (
              <CaretUpIcon weight="bold" />
            ) : (
              <CaretDownIcon weight="bold" />
            )
          }
          iconRight
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mb-0 mt-1 ps-0 list-none flex flex-col gap-2">
          {volumes.map((volume) => (
            <li key={volume.uuid} className="text-sm">
              <div className="font-medium text-secondary">{volume.name}</div>
              {volume.details_hidden ? (
                <DetailsHiddenNote />
              ) : (
                <>
                  <div>
                    {formatBound(volume)}
                    {': '}
                    {renderFieldOrDash(formatBindings(volume))}
                  </div>
                  {(volume.drift?.length > 0 ||
                    volume.single_point_of_failure) && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {volume.drift?.length > 0 && (
                        <DriftBadges drift={volume.drift} />
                      )}
                      {volume.single_point_of_failure && (
                        <Badge variant="danger">
                          {translate('Single point of failure')}
                        </Badge>
                      )}
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
};

export const AnalysisTab: FC<{
  infosystem: InfosystemEnvironment;
  canManage: boolean;
}> = ({ infosystem, canManage }) => {
  const queryClient = useQueryClient();
  const { showSuccess } = useNotify();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [ANALYSIS_QUERY_KEY, infosystem.uuid],
    queryFn: () =>
      infosystemEnvironmentsAnalysisRetrieve({
        path: { uuid: infosystem.uuid },
      }).then(
        // The calculated availability is not in the SDK yet.
        (response) => response.data as unknown as AnalysisData,
      ),
  });

  const reevaluate = useManagedMutation({
    mutationFn: () =>
      infosystemEnvironmentsReevaluate({
        path: { uuid: infosystem.uuid },
      }).then((response) => response.data),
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

  const columns = useMemo<Column<FoldedAnalysisComponent>[]>(
    () => [
      {
        title: translate('Component'),
        render: ({ row }) => (
          <div>
            <div className="font-medium">{row.name}</div>
            <div className="text-sm text-tertiary">
              {getRoleLabel(row.role)} · {getKindLabel(row.kind)}
            </div>
            {row.kind === 'reference' && (
              // Its resources, sites and single point of failure are those
              // of the component it uses.
              <div className="mt-1 text-sm">
                <SharedFrom
                  infosystemUuid={row.referenced?.environment_uuid}
                  infosystemName={row.referenced?.environment_name}
                  componentName={row.referenced?.component_name}
                  broken={row.broken}
                  showComponent
                />
              </div>
            )}
            {row.details_hidden && <DetailsHiddenNote />}
          </div>
        ),
      },
      {
        title: translate('Bound'),
        render: ({ row }) =>
          row.details_hidden ? renderFieldOrDash(null) : formatBound(row),
      },
      {
        title: translate('Resources'),
        render: ({ row }) => (
          <div>
            {renderFieldOrDash(formatBindings(row))}
            <VolumeDetails volumes={row.volumes} />
          </div>
        ),
      },
      {
        title: translate('Drift'),
        render: ({ row }) =>
          row.details_hidden ? (
            renderFieldOrDash(null)
          ) : (
            <DriftBadges drift={getFoldedDrift(row)} />
          ),
      },
      {
        title: translate('Single point of failure'),
        render: ({ row }) =>
          row.details_hidden ? (
            renderFieldOrDash(null)
          ) : isFoldedSinglePoint(row) ? (
            <Badge variant="danger">{translate('Yes')}</Badge>
          ) : (
            translate('No')
          ),
      },
      {
        title: translate('Held elsewhere'),
        render: ({ row }) => {
          const held = [row, ...row.volumes].flatMap(
            (component) => component.held_elsewhere ?? [],
          );
          return held.length ? (
            <ul className="mb-0 ps-4 list-disc">
              {held.map((item, index) => (
                // A resource may be held by several components.
                <li key={`${item.resource_uuid}-${index}`}>
                  {/* Null for an infosystem the user may not see. */}
                  {item.component_name && item.environment_name
                    ? translate(
                        '{resource} is bound to {component} of {infosystem}',
                        {
                          resource: item.resource_name,
                          component: item.component_name,
                          infosystem: item.environment_name,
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
          );
        },
      },
    ],
    [],
  );

  const rows = useMemo(() => foldAnalysisRows(data?.components || []), [data]);

  if (isLoading) return <LoadingSpinner />;
  if (isError || !data) return <LoadingErred loadData={refetch} />;

  // A project member's analysis leaves these components out of its findings.
  const hiddenNote = getHiddenComponentsNote(
    data.components.filter((component) => component.details_hidden).length,
  );

  const availability = getAvailability(data);

  return (
    <>
      <div className="mb-3 flex justify-end">
        <HowItWorksButton analysis={data} />
      </div>
      <StatCardGrid stats={getResilienceStats(data)} />
      {availability && availability.components.length > 0 && (
        <div className="mb-4">
          <CalculationTable
            infosystemUuid={infosystem.uuid}
            availability={availability}
          />
        </div>
      )}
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
          {data.broken_references?.length > 0 && (
            <AlertItem
              variant="warning"
              type="floating"
              className="mb-4"
              title={
                data.broken_references.length === 1
                  ? translate('Broken reference: {names}', {
                      names: data.broken_references[0],
                    })
                  : translate('Broken references: {names}', {
                      names: data.broken_references.join(', '),
                    })
              }
              body={translate(
                'The component a shared component used was deleted from the infosystem that owned it, so it has no resources now. Delete it, or add that part as a component of this infosystem.',
              )}
              data-testid="broken-references"
            />
          )}
          <SimpleTable<FoldedAnalysisComponent>
            columns={columns}
            rows={rows}
            rowKey="uuid"
          />
          {hiddenNote && (
            <p className="text-sm text-tertiary mt-3 mb-0">{hiddenNote}</p>
          )}
          {'reason' in data.availability && data.availability.reason && (
            <p className="text-sm text-tertiary mt-3 mb-0">
              {data.availability.reason}
            </p>
          )}
        </CardContent>
      </Card>
    </>
  );
};
