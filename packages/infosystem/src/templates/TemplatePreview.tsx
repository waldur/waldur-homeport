import { FC, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { InfosystemTemplate, TemplateComponent } from 'waldur-js-client';
import { SimpleTable } from 'waldur-table';
import { Column } from 'waldur-table';
import { renderFieldOrDash } from 'waldur-table';
import { Badge } from 'waldur-ui';

import { TopologyEdge, TopologyNode } from '../topology/graph';
import { TopologyGraph } from '../topology/TopologyGraph';
import { getRoleLabel } from '../utils';

import { formatSizing } from './utils';

/** The template's functions and connections as the topology graph draws them. */
const getDiagram = (template: InfosystemTemplate) => {
  const nodes: TopologyNode[] = (template.components || []).map(
    (component) => ({
      key: component.name,
      name: component.name,
      role: component.role,
      count: component.count ?? null,
      spof: component.critical && (component.count ?? 1) < 2,
    }),
  );
  const names = new Set(nodes.map((node) => node.key));
  const edges: TopologyEdge[] = (template.dependencies || [])
    .filter(
      (dependency) =>
        names.has(dependency.from_component) &&
        names.has(dependency.to_component),
    )
    .map((dependency, index) => ({
      key: `${dependency.from_component}-${dependency.to_component}-${index}`,
      from: dependency.from_component,
      to: dependency.to_component,
      port: dependency.port,
      type: dependency.type,
      status: 'confirmed',
    }));
  return { nodes, edges };
};

const getColumns = (
  template: InfosystemTemplate,
): Column<TemplateComponent>[] => [
  {
    title: translate('Function'),
    render: ({ row }) => (
      <div>
        <div className="font-medium">{row.name}</div>
        {row.description && (
          <div className="text-xs text-tertiary">{row.description}</div>
        )}
      </div>
    ),
  },
  {
    title: translate('Role'),
    render: ({ row }) => renderFieldOrDash(row.role && getRoleLabel(row.role)),
  },
  {
    title: translate('Category'),
    render: ({ row }) => renderFieldOrDash(row.category_title),
  },
  {
    title: translate('Count'),
    render: ({ row }) =>
      row.required_count && row.required_count !== row.count
        ? translate('{count} (at least {required})', {
            count: row.count ?? 1,
            required: row.required_count,
          })
        : (row.count ?? 1),
  },
  {
    title: translate('Base sizing'),
    render: ({ row }) =>
      renderFieldOrDash(
        formatSizing(
          row.sizing,
          template.category_components?.[row.category || ''],
        ),
      ),
  },
  {
    title: translate('Notes'),
    render: ({ row }) =>
      row.critical || row.entry_point ? (
        <div className="flex flex-wrap gap-1">
          {row.entry_point && (
            <Badge variant="neutral">{translate('Entry point')}</Badge>
          )}
          {row.critical && (
            <Badge variant="warning">{translate('Critical')}</Badge>
          )}
        </div>
      ) : null,
  },
];

/**
 * What a template contains, before anyone picks it: its description, its
 * functions as a diagram with their connections, and each function's role,
 * category, count and sizing at the medium size, which the size chosen
 * and the environment scale.
 */
export const TemplatePreview: FC<{
  template: InfosystemTemplate;
  /** Leave the diagram out where space is short. */
  hideDiagram?: boolean;
}> = ({ template, hideDiagram }) => {
  const components = template.components || [];
  const diagram = useMemo(() => getDiagram(template), [template]);
  const columns = useMemo(() => getColumns(template), [template]);
  const critical = components.filter((component) => component.critical);
  return (
    <div className="flex flex-col gap-4" data-testid="template-preview">
      {template.description && (
        <p className="mb-0 text-secondary">{template.description}</p>
      )}
      <div className="text-sm text-tertiary">
        {[
          translate('{count} functions', { count: components.length }),
          translate('{count} connections', {
            count: diagram.edges.length,
          }),
          critical.length
            ? translate('{count} critical', { count: critical.length })
            : null,
          translate('Version {version}', { version: template.version }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </div>
      {!hideDiagram && components.length > 1 && (
        <TopologyGraph nodes={diagram.nodes} edges={diagram.edges} />
      )}
      {components.length ? (
        <SimpleTable<TemplateComponent> columns={columns} rows={components} />
      ) : (
        <p className="mb-0 text-tertiary">
          {translate('The template has no functions yet.')}
        </p>
      )}
    </div>
  );
};
