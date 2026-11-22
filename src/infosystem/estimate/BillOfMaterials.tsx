import {
  ArrowCounterClockwiseIcon,
  ArrowsLeftRightIcon,
  CopyIcon,
  SlidersHorizontalIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { FC, Fragment, ReactNode, useState } from 'react';
import {
  Component,
  EstimateResource,
  EstimateUsageComponent,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BaseButton,
  MiddleTruncate,
  NativeSelect,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ResourceLink } from '@/resource/ResourceLink';
import { ActionsDropdown } from '@/table/ActionsDropdown';

import { usePlanInfo } from '../hooks';
import { getDetailsHiddenLabel, getKindLabel, getRoleLabel } from '../utils';

import {
  differenceClass,
  PlanPanel,
  ResizePanel,
  signed,
} from './ResourcePanels';
import {
  Addition,
  describeUnitPrice,
  formatLimit,
  getLimitLines,
  isEdited,
  ResourceEdit,
  Scenario,
} from './scenario';
import { ScenarioError } from './useScenarioEstimate';

const COLUMNS = 6;

type Panel = { key: string; kind: 'resize' | 'plan' } | null;

const getStatusLabel = (status: string) =>
  ({
    resized: translate('Resized'),
    switched: translate('Plan changed'),
    removed: translate('Removed'),
    added: translate('New'),
  })[status];

const UsageChip: FC<{ usage: EstimateUsageComponent; unit: string }> = ({
  usage,
  unit,
}) => (
  <Badge
    variant="neutral"
    tooltip={translate(
      '{price}. Not estimated: it is billed as usage is reported.',
      { price: describeUnitPrice(usage, unit) },
    )}
  >
    {translate('Usage-based: {component}', { component: usage.name })}
  </Badge>
);

const Badges: FC<{ entry: EstimateResource; status?: string }> = ({
  entry,
  status,
}) => {
  const label = status && getStatusLabel(status);
  const unit = entry.changed_plan_unit || entry.plan_unit;
  if (!label && !entry.unpriced && !entry.usage_components.length) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {label && (
        <Badge variant={status === 'removed' ? 'danger' : 'warning'}>
          {label}
        </Badge>
      )}
      {entry.unpriced && (
        <Badge
          variant="warning"
          tooltip={translate(
            'The plan has no recurring price, so the estimate counts this resource as free.',
          )}
        >
          {translate('No price on this plan')}
        </Badge>
      )}
      {entry.usage_components.map((usage) => (
        <UsageChip key={usage.type} usage={usage} unit={unit} />
      ))}
    </div>
  );
};

/** "16 cores · 64 GB RAM", with "16 → 24 cores" where the scenario differs. */
const LimitsSummary: FC<{ entry: EstimateResource; edit?: ResourceEdit }> = ({
  entry,
  edit,
}) => {
  const lines = getLimitLines(entry, edit);
  if (!lines.length) return <span className="text-tertiary">—</span>;
  return (
    <span>
      {lines.map((line, index) => {
        const changed =
          line.changed !== undefined && line.changed !== line.current;
        return (
          <Fragment key={line.type}>
            {index > 0 && <span className="text-tertiary"> · </span>}
            {changed ? (
              <span className="font-medium whitespace-nowrap">
                {line.current === undefined ? '' : `${line.current} → `}
                {formatLimit(line.changed, line.price, line.type)}
              </span>
            ) : (
              <span className="whitespace-nowrap">
                {formatLimit(line.current, line.price, line.type)}
              </span>
            )}
          </Fragment>
        );
      })}
    </span>
  );
};

const Money: FC<{
  entry?: EstimateResource;
  removed?: boolean;
  concealed: boolean;
}> = ({ entry, removed, concealed }) => {
  if (concealed || !entry) {
    return (
      <>
        <TableCell />
        <TableCell />
        <TableCell />
      </>
    );
  }
  return (
    <>
      <TableCell
        className={`text-end whitespace-nowrap ${removed ? 'line-through' : ''}`}
      >
        {entry.status === 'added' ? '—' : defaultCurrency(entry.current)}
      </TableCell>
      <TableCell className="text-end whitespace-nowrap">
        {removed ? '—' : defaultCurrency(entry.changed)}
        {!removed && entry.usage_components.length > 0 && (
          <div className="text-xs text-tertiary">{translate('plus usage')}</div>
        )}
      </TableCell>
      <TableCell
        className={`text-end whitespace-nowrap font-medium ${differenceClass(entry.difference)}`}
      >
        {Number(entry.difference) === 0 ? '—' : signed(entry.difference)}
      </TableCell>
    </>
  );
};

const RowError: FC<{ error?: ScenarioError; owner: string }> = ({
  error,
  owner,
}) =>
  error && error.owner === owner ? (
    <AlertItem
      variant="error"
      type="floating"
      iconSize="sm"
      className="mt-2"
      role="alert"
      title={error.messages.join(' ') || translate('This change is refused.')}
    />
  ) : null;

interface BillOfMaterialsProps {
  components: Component[];
  resources: EstimateResource[];
  additionEntries: Record<string, EstimateResource>;
  scenario: Scenario;
  error?: ScenarioError;
  concealed: boolean;
  /** Projects an addition may go to, when the infosystem has none. */
  projects?: { uuid: string; name: string }[];
  defaultProject?: string;
  setEdit(uuid: string, edit: ResourceEdit | undefined): void;
  setAdditions(update: (additions: Addition[]) => Addition[]): void;
}

const statusOf = (entry: EstimateResource, edit?: ResourceEdit) => {
  if (edit?.removed) return 'removed';
  if (!isEdited(entry, edit)) return entry.status;
  if (edit?.plan && edit.plan !== entry.plan_uuid) return 'switched';
  return 'resized';
};

const ResourceRow: FC<
  BillOfMaterialsProps & {
    entry: EstimateResource;
    componentUuid: string;
    panel: Panel;
    setPanel(panel: Panel): void;
  }
> = (props) => {
  const { entry, scenario, setEdit, setAdditions, panel, setPanel } = props;
  const uuid = entry.uuid;
  const edit = scenario.edits[uuid];
  const edited = isEdited(entry, edit);
  const removed = Boolean(edit?.removed);
  const status = statusOf(entry, edit);
  const key = `${props.componentUuid}-${uuid}`;
  const open = panel?.key === key ? panel.kind : null;
  const plan =
    edit?.plan && edit.plan !== entry.plan_uuid
      ? `${entry.plan_name} → ${entry.changed_plan_name || '…'}`
      : entry.plan_name;
  const update = (next: ResourceEdit) => setEdit(uuid, next);
  // Only the plan's own limit components change what the resource costs.
  const resizable = getLimitLines(entry).some((line) => line.price);
  return (
    <>
      <TableRow
        data-testid="estimate-resource-row"
        data-state={edited ? 'changed' : undefined}
        className={
          removed
            ? 'bg-danger-subtle'
            : edited
              ? 'bg-warning-subtle'
              : undefined
        }
      >
        <TableCell className="ps-8">
          <div className={removed ? 'line-through' : undefined}>
            <ResourceLink
              uuid={uuid}
              label={<MiddleTruncate text={entry.name} />}
            />
            <div className="text-tertiary">
              {[entry.offering_name, plan].filter(Boolean).join(' · ')}
            </div>
          </div>
          <Badges entry={entry} status={status} />
          <RowError error={props.error} owner={uuid} />
        </TableCell>
        <TableCell className={removed ? 'line-through' : undefined}>
          {removed || props.concealed || !resizable ? (
            <LimitsSummary entry={entry} edit={edit} />
          ) : (
            <div className="flex flex-col items-start gap-1">
              <LimitsSummary entry={entry} edit={edit} />
              <BaseButton
                size="sm"
                variant="tertiary-ghost"
                label={translate('Resize')}
                iconNode={<SlidersHorizontalIcon weight="bold" />}
                aria-expanded={open === 'resize'}
                onClick={() =>
                  setPanel(open === 'resize' ? null : { key, kind: 'resize' })
                }
              />
            </div>
          )}
        </TableCell>
        <Money entry={entry} removed={removed} concealed={props.concealed} />
        <TableCell className="text-end">
          {!props.concealed && (
            <ActionsDropdown row={entry}>
              {!removed && resizable && (
                <ActionItem
                  title={translate('Resize')}
                  iconNode={<SlidersHorizontalIcon weight="bold" />}
                  action={() =>
                    setPanel(open === 'resize' ? null : { key, kind: 'resize' })
                  }
                />
              )}
              {!removed && (
                <ActionItem
                  title={translate('Change plan')}
                  iconNode={<ArrowsLeftRightIcon weight="bold" />}
                  action={() =>
                    setPanel(open === 'plan' ? null : { key, kind: 'plan' })
                  }
                />
              )}
              {entry.plan_uuid && (
                <ActionItem
                  title={translate('Add another like this')}
                  iconNode={<CopyIcon weight="bold" />}
                  action={() =>
                    setAdditions((additions) => [
                      ...additions,
                      {
                        key: `copy-${Date.now()}-${additions.length}`,
                        componentUuid: props.componentUuid,
                        plan: entry.plan_uuid,
                        project: entry.project_uuid,
                        name: translate('{name} (copy)', { name: entry.name }),
                        limits: entry.limits,
                      },
                    ])
                  }
                />
              )}
              {edited && (
                <ActionItem
                  title={translate('Revert changes')}
                  iconNode={<ArrowCounterClockwiseIcon weight="bold" />}
                  action={() => {
                    setEdit(uuid, undefined);
                    setPanel(null);
                  }}
                />
              )}
              <ActionItem
                title={removed ? translate('Keep') : translate('Remove')}
                iconNode={
                  removed ? (
                    <ArrowCounterClockwiseIcon weight="bold" />
                  ) : (
                    <TrashIcon weight="bold" />
                  )
                }
                className={removed ? undefined : 'text-danger'}
                action={() => {
                  update({ ...edit, removed: !removed });
                  setPanel(null);
                }}
              />
            </ActionsDropdown>
          )}
        </TableCell>
      </TableRow>
      {open && !removed && (
        <TableRow hoverable={false}>
          <TableCell colSpan={COLUMNS} className="ps-8 bg-secondary">
            {open === 'resize' ? (
              <ResizePanel
                resource={entry}
                edit={edit}
                onChange={update}
                onClose={() => setPanel(null)}
              />
            ) : (
              <PlanPanel
                resource={entry}
                edit={edit}
                onChange={update}
                onClose={() => setPanel(null)}
              />
            )}
          </TableCell>
        </TableRow>
      )}
    </>
  );
};

const AdditionRow: FC<
  BillOfMaterialsProps & { addition: Addition; entry?: EstimateResource }
> = (props) => {
  const { addition, entry, setAdditions } = props;
  return (
    <TableRow data-testid="estimate-addition-row" className="bg-warning-subtle">
      <TableCell className="ps-8">
        <span className="font-medium">
          <MiddleTruncate
            text={entry?.name || addition.name || translate('New resource')}
          />
        </span>
        {entry && (
          <div className="text-tertiary">
            {[entry.offering_name, entry.changed_plan_name]
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
        {entry && <Badges entry={entry} status="added" />}
        <RowError error={props.error} owner={addition.key} />
      </TableCell>
      <TableCell>{entry && <LimitsSummary entry={entry} />}</TableCell>
      <Money entry={entry} concealed={props.concealed} />
      <TableCell className="text-end">
        <ActionsDropdown row={addition}>
          <ActionItem
            title={translate('Remove from the scenario')}
            iconNode={<TrashIcon weight="bold" />}
            className="text-danger"
            action={() =>
              setAdditions((additions) =>
                additions.filter((item) => item.key !== addition.key),
              )
            }
          />
        </ActionsDropdown>
      </TableCell>
    </TableRow>
  );
};

const PlannedRow: FC<BillOfMaterialsProps & { component: Component }> = (
  props,
) => {
  const { component, scenario, setAdditions, projects } = props;
  const key = `planned-${component.uuid}`;
  const addition = scenario.additions.find((item) => item.key === key);
  const entry = props.additionEntries[key];
  const { data: planInfo } = usePlanInfo(component.intended_plan);
  const project = addition?.project || props.defaultProject;
  const toggle = (checked: boolean) =>
    setAdditions((additions) =>
      checked
        ? [
            ...additions,
            {
              key,
              componentUuid: component.uuid,
              planned: true,
              project,
            },
          ]
        : additions.filter((item) => item.key !== key),
    );
  return (
    <TableRow
      data-testid="estimate-planned-row"
      className={addition ? 'bg-warning-subtle' : undefined}
    >
      <TableCell className="ps-8">
        <span className="text-secondary">
          {component.intended_plan
            ? translate('Not ordered yet: {plan}', {
                plan: planInfo
                  ? `${planInfo.offering_name} · ${planInfo.plan_name}`
                  : '…',
              })
            : translate('Not ordered yet, and no plan is chosen for it.')}
        </span>
        {addition && entry && <Badges entry={entry} status="added" />}
        {addition && projects && (
          <div className="mt-2 max-w-xs">
            <NativeSelect
              size="sm"
              aria-label={translate('Project')}
              value={project || ''}
              onChange={(event) =>
                setAdditions((additions) =>
                  additions.map((item) =>
                    item.key === key
                      ? { ...item, project: event.target.value }
                      : item,
                  ),
                )
              }
            >
              <option value="">{translate('Select project...')}</option>
              {projects.map((item) => (
                <option key={item.uuid} value={item.uuid}>
                  {item.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        <RowError error={props.error} owner={key} />
      </TableCell>
      <TableCell>
        {addition && entry ? <LimitsSummary entry={entry} /> : null}
      </TableCell>
      <Money entry={addition ? entry : undefined} concealed={props.concealed} />
      <TableCell className="text-end">
        {component.intended_plan && (
          <Switch
            size="sm"
            checked={Boolean(addition)}
            onCheckedChange={toggle}
            label={translate('Include')}
          />
        )}
      </TableCell>
    </TableRow>
  );
};

const GroupHeader: FC<{ component: Component; children?: ReactNode }> = ({
  component,
  children,
}) => (
  <TableRow hoverable={false} className="bg-secondary">
    <TableCell colSpan={COLUMNS}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{component.name}</span>
        {component.role && component.role !== 'other' && (
          <span className="text-tertiary">{getRoleLabel(component.role)}</span>
        )}
        <Badge variant={component.kind === 'bound' ? 'primary' : 'neutral'}>
          {getKindLabel(component.kind)}
        </Badge>
        {children}
      </div>
    </TableCell>
  </TableRow>
);

const EmptyRow: FC<{ children: ReactNode }> = ({ children }) => (
  <TableRow hoverable={false}>
    <TableCell colSpan={COLUMNS} className="ps-8 text-tertiary">
      {children}
    </TableCell>
  </TableRow>
);

const KIND_ORDER = { bound: 0, planned: 1 };

/**
 * What the infosystem consists of and what each part costs: its components,
 * the resources bound to each, and what the scenario does to them.
 */
export const BillOfMaterials: FC<BillOfMaterialsProps> = (props) => {
  const { components, resources, scenario, additionEntries } = props;
  const [panel, setPanel] = useState<Panel>(null);
  const bound = resources.filter((entry) => entry.uuid);
  // The parts that cost most come first.
  const costOf = (component: Component) =>
    bound
      .filter((entry) =>
        entry.components.some((ref) => ref.uuid === component.uuid),
      )
      .reduce((sum, entry) => sum + Number(entry.current), 0);
  const shown = components
    .filter((component) => component.kind in KIND_ORDER)
    .sort(
      (a, b) =>
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        costOf(b) - costOf(a) ||
        a.name.localeCompare(b.name),
    );
  const grouped = new Set(shown.map((component) => component.uuid));
  const ungrouped = bound.filter(
    (entry) => !entry.components.some((ref) => grouped.has(ref.uuid)),
  );
  const copies = (componentUuid?: string) =>
    scenario.additions
      .filter((addition) => !addition.planned)
      .filter((addition) => addition.componentUuid === componentUuid);

  return (
    <Table density="compact" data-testid="bill-of-materials">
      <TableHeader>
        <TableRow hoverable={false}>
          <TableHead>{translate('Resource')}</TableHead>
          <TableHead>{translate('Size')}</TableHead>
          <TableHead className="text-end">{translate('Monthly now')}</TableHead>
          <TableHead className="text-end">
            {translate('Monthly after')}
          </TableHead>
          <TableHead className="text-end">{translate('Difference')}</TableHead>
          <TableHead>
            <span className="sr-only">{translate('Actions')}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {shown.map((component) => {
          if (component.details_hidden) {
            return (
              <GroupHeader key={component.uuid} component={component}>
                <span className="text-tertiary">{getDetailsHiddenLabel()}</span>
              </GroupHeader>
            );
          }
          if (component.kind === 'planned') {
            return (
              <Fragment key={component.uuid}>
                <GroupHeader component={component} />
                <PlannedRow {...props} component={component} />
              </Fragment>
            );
          }
          const rows = bound.filter((entry) =>
            entry.components.some((ref) => ref.uuid === component.uuid),
          );
          const added = copies(component.uuid);
          return (
            <Fragment key={component.uuid}>
              <GroupHeader component={component} />
              {rows.map((entry) => (
                <ResourceRow
                  key={entry.uuid}
                  {...props}
                  entry={entry}
                  componentUuid={component.uuid}
                  panel={panel}
                  setPanel={setPanel}
                />
              ))}
              {added.map((addition) => (
                <AdditionRow
                  key={addition.key}
                  {...props}
                  addition={addition}
                  entry={additionEntries[addition.key]}
                />
              ))}
              {!rows.length && !added.length && (
                <EmptyRow>
                  {translate('No resource is bound to this component.')}
                </EmptyRow>
              )}
            </Fragment>
          );
        })}
        {ungrouped.map((entry) => (
          <ResourceRow
            key={entry.uuid}
            {...props}
            entry={entry}
            componentUuid=""
            panel={panel}
            setPanel={setPanel}
          />
        ))}
      </TableBody>
    </Table>
  );
};
