import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { useFormState } from 'react-final-form';
import {
  InfosystemEnvironment,
  infosystemEnvironmentsPreviewSelector,
  PreviewHeldResource,
  PreviewResource,
  PreviewUnboundResource,
  SelectorPreview as SelectorPreviewResult,
} from 'waldur-js-client';

import { Badge, Card, NoResult } from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { useDebouncedValue } from '@/core/useDebouncedValue';
import { translate } from '@/i18n';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import { ComponentFormValues, toComponentPayload } from '../utils';

/** Typing in the name pattern asks again once it rests this long. */
const PREVIEW_DELAY = 400;

const PREVIEW_QUERY_KEY = 'InfosystemSelectorPreview';

type Change = 'bind' | 'unbind' | 'kept' | 'held';

type PreviewRow = (
  PreviewResource | PreviewUnboundResource | PreviewHeldResource
) & { change: Change };

/** The rows of a preview, the changes first. */
const toPreviewRows = (result: SelectorPreviewResult): PreviewRow[] => [
  ...result.would_bind.map((row) => ({ ...row, change: 'bind' as const })),
  ...result.would_unbind.map((row) => ({ ...row, change: 'unbind' as const })),
  ...result.kept.map((row) => ({ ...row, change: 'kept' as const })),
  ...result.held_elsewhere.map((row) => ({ ...row, change: 'held' as const })),
];

/** The selector the form values save, or null when it picks nothing itself. */
export const getFormSelector = (values: ComponentFormValues) =>
  values.kind === 'bound'
    ? ((toComponentPayload(values).selector as Record<string, string>) ?? null)
    : null;

/** What the selector would bind now, asked again as it changes. */
const useSelectorPreview = (
  infosystemUuid: string,
  selector: Record<string, string> | null,
  componentUuid?: string,
  enabled = true,
) => {
  const key = useDebouncedValue(
    selector ? JSON.stringify(selector) : '',
    PREVIEW_DELAY,
  );
  return useQuery({
    queryKey: [PREVIEW_QUERY_KEY, infosystemUuid, componentUuid, key],
    queryFn: () =>
      infosystemEnvironmentsPreviewSelector({
        path: { uuid: infosystemUuid },
        body: { selector: JSON.parse(key), component: componentUuid },
      }).then((response) => response.data),
    enabled: enabled && Boolean(key),
  });
};

const ChangeBadge: FC<{ row: PreviewRow }> = ({ row }) => {
  if (row.change === 'bind') {
    return <Badge variant="success">{translate('Will be bound')}</Badge>;
  }
  if (row.change === 'unbind') {
    return <Badge variant="danger">{translate('Will be unbound')}</Badge>;
  }
  if (row.change === 'kept') {
    return <Badge variant="neutral">{translate('Stays bound')}</Badge>;
  }
  const held = row as PreviewHeldResource;
  return (
    <span className="inline-flex flex-col gap-1">
      <Badge variant="warning">{translate('Held elsewhere')}</Badge>
      <span className="text-xs text-tertiary">
        {held.component_name
          ? translate('By {component} of {infosystem}', {
              component: held.component_name,
              infosystem: held.environment_name,
            })
          : translate('By an infosystem not shown to you')}
      </span>
    </span>
  );
};

const getColumns = (): Column<PreviewRow>[] => [
  { title: translate('Resource'), render: ({ row }) => <>{row.name}</> },
  {
    title: translate('Offering'),
    render: ({ row }) => <>{row.offering_name}</>,
  },
  {
    title: translate('Plan'),
    render: ({ row }) => renderFieldOrDash(row.plan_name),
  },
  {
    title: translate('Project'),
    render: ({ row }) => <>{row.project_name}</>,
  },
  { title: translate('State'), render: ({ row }) => <>{row.state}</> },
  { title: translate('Change'), render: ChangeBadge },
];

/** One line on what saving would do, for the screen reader and the eye. */
const summarizePreview = (result: SelectorPreviewResult) => {
  const parts = [
    translate('{count} to bind', { count: result.would_bind.length }),
  ];
  if (result.would_unbind.length) {
    parts.push(
      translate('{count} to unbind', { count: result.would_unbind.length }),
    );
  }
  if (result.kept.length) {
    parts.push(translate('{count} stay bound', { count: result.kept.length }));
  }
  if (result.held_elsewhere.length) {
    parts.push(
      translate('{count} held by other components', {
        count: result.held_elsewhere.length,
      }),
    );
  }
  return parts.join(' · ');
};

/**
 * The resources the selector in the form would bind now, and for an
 * existing component what it would unbind, before anything is saved. Shown
 * while the component is bound and its resources are found by a selector.
 */
export const SelectorPreview: FC<{
  infosystem: InfosystemEnvironment;
  componentUuid?: string;
}> = ({ infosystem, componentUuid }) => {
  const { values } = useFormState<ComponentFormValues>();
  const selector = getFormSelector(values);
  const isSelector = selector?.type === 'resource';
  // A component bound by hand keeps what was bound by hand, and loses what
  // its former selector bound: an existing one is still asked.
  const shown = isSelector || (Boolean(componentUuid) && Boolean(selector));
  const preview = useSelectorPreview(
    infosystem.uuid,
    selector,
    componentUuid,
    shown,
  );
  const columns = useMemo(getColumns, []);
  if (!shown) return null;
  return (
    <section
      className="mt-2 flex flex-col gap-2"
      aria-labelledby="selector-preview-title"
      data-testid="selector-preview"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h5 id="selector-preview-title" className="mb-0 text-sm font-semibold">
          {componentUuid
            ? translate('Change on save')
            : translate('Resources it would bind now')}
        </h5>
        {preview.data && (
          <span
            className="text-sm text-tertiary"
            role="status"
            data-testid="selector-preview-summary"
          >
            {summarizePreview(preview.data)}
          </span>
        )}
      </div>
      {preview.isLoading ? (
        <LoadingSpinner />
      ) : preview.error ? (
        <LoadingErred loadData={() => preview.refetch()} />
      ) : preview.data ? (
        (() => {
          const rows = toPreviewRows(preview.data);
          return rows.length ? (
            <Card bordered className="max-h-72 overflow-auto">
              <SimpleTable<PreviewRow>
                rows={rows}
                columns={columns}
                rowKey="uuid"
              />
            </Card>
          ) : (
            <NoResult
              title={translate('No resource matches')}
              message={translate(
                'No resource of the organization matches the selector now. It binds the resources that match later, as they appear.',
              )}
              noAction
            />
          );
        })()
      ) : null}
    </section>
  );
};
