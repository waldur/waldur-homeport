import { TrashIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Component, Infosystem, projectsList } from 'waldur-js-client';

import {
  AsyncSelect,
  BaseButton,
  FormField,
  FormLabel,
  FormText,
  Input,
  NativeSelect,
  NumberInput,
} from 'waldur-ui';

import { STALE_TIME } from '@/core/constants';
import { translate } from '@/i18n';
import { publicOfferingsAutocomplete } from '@/marketplace/common/autocompletes';

import {
  BoundResource,
  useOfferingPlans,
  usePlanInfo,
  useResource,
} from '../hooks';
import { ChangeRow, getActionLabel, getChangeRowProblem } from '../utils';

import { PlanLimitsEditor } from './PlanLimitsEditor';

interface EditorProps {
  row: ChangeRow;
  index: number;
  onChange(row: ChangeRow): void;
  onRemove(): void;
  infosystem: Infosystem;
  boundResources: BoundResource[];
  plannedComponents: Component[];
}

const ACTIONS = ['resize', 'switch', 'add', 'remove'] as const;

const Field: FC<{
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ label, hint, className, children }) => (
  <FormField className={className}>
    <FormLabel>{label}</FormLabel>
    {children}
    {hint && <FormText>{hint}</FormText>}
  </FormField>
);

const ResourceSelect: FC<{
  value?: string;
  onChange(value: string): void;
  resources: BoundResource[];
}> = ({ value, onChange, resources }) => (
  <Field
    label={translate('Bound resource')}
    hint={
      resources.length
        ? undefined
        : translate('No resource is bound to this infosystem yet.')
    }
  >
    <NativeSelect
      value={value || ''}
      onChange={(event) => onChange(event.target.value)}
      disabled={!resources.length}
    >
      <option value="">{translate('Select resource...')}</option>
      {resources.map((resource) => (
        <option key={resource.uuid} value={resource.uuid}>
          {resource.name} ({resource.components.join(', ')})
        </option>
      ))}
    </NativeSelect>
  </Field>
);

const LimitInputs: FC<{
  types: { type: string; name?: string; unit?: string; current?: number }[];
  limits: ChangeRow['limits'];
  onChange(limits: ChangeRow['limits']): void;
}> = ({ types, limits, onChange }) =>
  types.length ? (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-3">
      {types.map((item) => (
        <Field
          key={item.type}
          label={item.name || item.type}
          hint={
            item.current !== undefined
              ? translate('Now: {value}', { value: item.current })
              : undefined
          }
        >
          <NumberInput
            value={limits?.[item.type] ?? ''}
            min={0}
            unit={item.unit || undefined}
            placeholder={
              item.current !== undefined ? String(item.current) : undefined
            }
            onValueChange={(value) =>
              onChange({ ...(limits || {}), [item.type]: value })
            }
          />
        </Field>
      ))}
    </div>
  ) : null;

const ResizeFields: FC<EditorProps> = ({ row, onChange, boundResources }) => {
  const { data: resource, isLoading } = useResource(row.resource);
  const types = useMemo(
    () =>
      Object.entries(resource?.limits || {}).map(([type, current]) => ({
        type,
        current: current as number,
      })),
    [resource],
  );
  return (
    <>
      <ResourceSelect
        value={row.resource}
        resources={boundResources}
        onChange={(resource) => onChange({ ...row, resource, limits: {} })}
      />
      {row.resource && !isLoading && !types.length && (
        <FormText>
          {translate('This resource has no limits to change.')}
        </FormText>
      )}
      {resource && types.length > 0 && (
        <PlanLimitsEditor
          // A new resource starts from its own limits.
          key={resource.uuid}
          offeringUuid={resource.offering_uuid}
          planUuid={resource.plan_uuid}
          initialLimits={resource.limits as Record<string, number>}
          onChange={(limits) => onChange({ ...row, limits })}
          fallback={
            <LimitInputs
              types={types}
              limits={row.limits}
              onChange={(limits) => onChange({ ...row, limits })}
            />
          }
        />
      )}
    </>
  );
};

const SwitchFields: FC<EditorProps> = ({ row, onChange, boundResources }) => {
  const { data: resource } = useResource(row.resource);
  const { data: offering, isLoading } = useOfferingPlans(
    resource?.offering_uuid,
  );
  const plans = (offering?.plans || []).filter(
    (plan) => !plan.archived && plan.uuid !== resource?.plan_uuid,
  );
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
      <ResourceSelect
        value={row.resource}
        resources={boundResources}
        onChange={(resource) => onChange({ ...row, resource, plan: undefined })}
      />
      <Field
        label={translate('New plan')}
        hint={
          resource
            ? translate('Now on {plan} of {offering}.', {
                plan: resource.plan_name || '—',
                offering: resource.offering_name,
              })
            : undefined
        }
      >
        <NativeSelect
          value={row.plan || ''}
          onChange={(event) => onChange({ ...row, plan: event.target.value })}
          disabled={!resource || isLoading}
        >
          <option value="">{translate('Select plan...')}</option>
          {plans.map((plan) => (
            <option key={plan.uuid} value={plan.uuid}>
              {plan.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </div>
  );
};

const limitTypesOfPlan = (
  plans: { uuid: string; components: any[] }[] | undefined,
  planUuid: string | undefined,
) =>
  (plans || [])
    .find((plan) => plan.uuid === planUuid)
    ?.components.filter((component) => component.billing_type === 'limit')
    .map((component) => ({
      type: component.type,
      name: component.name,
      unit: component.measured_unit,
    })) || [];

const AddFromPlanFields: FC<EditorProps> = ({ row, onChange, infosystem }) => {
  const loadOfferings = useMemo(
    () =>
      publicOfferingsAutocomplete({
        allowed_customer_uuid: infosystem.customer,
      }),
    [infosystem.customer],
  );
  const { data: offering } = useOfferingPlans(row.offering?.uuid);
  const limitTypes = limitTypesOfPlan(offering?.plans, row.plan);
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
        <Field label={translate('Offering')}>
          <AsyncSelect
            value={row.offering}
            loadOptions={loadOfferings}
            defaultOptions
            getOptionValue={(option) => option.uuid}
            getOptionLabel={(option) => option.name || option.uuid}
            noOptionsMessage={() => translate('No offerings found')}
            placeholder={translate('Select offering...')}
            onChange={(option) =>
              onChange({
                ...row,
                offering: option
                  ? { uuid: option.uuid, name: option.name }
                  : null,
                plan: undefined,
                limits: {},
              })
            }
          />
        </Field>
        <Field label={translate('Plan')}>
          <NativeSelect
            value={row.plan || ''}
            onChange={(event) =>
              onChange({ ...row, plan: event.target.value, limits: {} })
            }
            disabled={!offering}
          >
            <option value="">{translate('Select plan...')}</option>
            {(offering?.plans || [])
              .filter((plan) => !plan.archived)
              .map((plan) => (
                <option key={plan.uuid} value={plan.uuid}>
                  {plan.name}
                </option>
              ))}
          </NativeSelect>
        </Field>
      </div>
      <PlanLimitsEditor
        key={`${row.offering?.uuid}-${row.plan}`}
        offeringUuid={row.offering?.uuid}
        planUuid={row.plan}
        onChange={(limits) => onChange({ ...row, limits })}
        fallback={
          <LimitInputs
            types={limitTypes}
            limits={row.limits}
            onChange={(limits) => onChange({ ...row, limits })}
          />
        }
      />
    </>
  );
};

const AddFromComponentFields: FC<EditorProps> = ({
  row,
  onChange,
  plannedComponents,
}) => {
  const component = plannedComponents.find(
    (item) => item.uuid === row.component,
  );
  const { data: planInfo } = usePlanInfo(component?.intended_plan);
  const { data: offering } = useOfferingPlans(planInfo?.offering_uuid);
  const limitTypes = limitTypesOfPlan(
    offering?.plans,
    component?.intended_plan,
  );
  return (
    <>
      <Field
        label={translate('Planned component')}
        hint={
          plannedComponents.length
            ? planInfo
              ? translate('Ordered on {plan} of {offering}.', {
                  plan: planInfo.plan_name,
                  offering: planInfo.offering_name,
                })
              : undefined
            : translate('This infosystem has no planned component.')
        }
      >
        <NativeSelect
          value={row.component || ''}
          onChange={(event) =>
            onChange({ ...row, component: event.target.value, limits: {} })
          }
          disabled={!plannedComponents.length}
        >
          <option value="">{translate('Select component...')}</option>
          {plannedComponents.map((item) => (
            <option key={item.uuid} value={item.uuid}>
              {item.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <PlanLimitsEditor
        key={`${planInfo?.offering_uuid}-${component?.intended_plan}`}
        offeringUuid={planInfo?.offering_uuid}
        planUuid={component?.intended_plan}
        onChange={(limits) => onChange({ ...row, limits })}
        fallback={
          <LimitInputs
            types={limitTypes}
            limits={row.limits}
            onChange={(limits) => onChange({ ...row, limits })}
          />
        }
      />
    </>
  );
};

const ProjectSelect: FC<EditorProps> = ({ row, onChange, infosystem }) => {
  const { data: projects = [] } = useQuery({
    queryKey: ['InfosystemCustomerProjects', infosystem.customer],
    queryFn: () =>
      projectsList({
        query: {
          customer: [infosystem.customer],
          field: ['uuid', 'name'],
          o: ['name'],
          page_size: 200,
        },
      }).then((response) => response.data),
    staleTime: STALE_TIME,
  });
  return (
    <Field
      label={translate('Project')}
      hint={translate('An addition needs a project to be priced in.')}
    >
      <NativeSelect
        value={row.project || ''}
        onChange={(event) => onChange({ ...row, project: event.target.value })}
      >
        <option value="">{translate('Select project...')}</option>
        {projects.map((project) => (
          <option key={project.uuid} value={project.uuid}>
            {project.name}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
};

const AddFields: FC<EditorProps> = (props) => {
  const { row, onChange, infosystem } = props;
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
        <Field label={translate('Add from')}>
          <NativeSelect
            value={row.addFrom || 'plan'}
            onChange={(event) =>
              onChange({
                ...row,
                addFrom: event.target.value as ChangeRow['addFrom'],
                plan: undefined,
                offering: null,
                component: undefined,
                limits: {},
              })
            }
          >
            <option value="plan">{translate('A plan')}</option>
            <option value="component">
              {translate('A planned component')}
            </option>
          </NativeSelect>
        </Field>
        <Field label={translate('Name')}>
          <Input
            value={row.name || ''}
            placeholder={translate('Optional')}
            onChange={(event) => onChange({ ...row, name: event.target.value })}
          />
        </Field>
      </div>
      {row.addFrom === 'component' ? (
        <AddFromComponentFields {...props} />
      ) : (
        <AddFromPlanFields {...props} />
      )}
      {!infosystem.project && <ProjectSelect {...props} />}
    </>
  );
};

/** One change of the scenario: its action and the fields that action needs. */
export const ChangeRowEditor: FC<EditorProps> = (props) => {
  const { row, index, onChange, onRemove, boundResources } = props;
  const problem = getChangeRowProblem(row);
  return (
    <div
      className="border border-secondary rounded-lg p-4 flex flex-col gap-3"
      data-testid="estimate-change-row"
    >
      <div className="flex items-end gap-3">
        <Field
          label={translate('Change {number}', { number: index + 1 })}
          className="grow"
        >
          <NativeSelect
            value={row.action}
            onChange={(event) =>
              onChange({
                key: row.key,
                action: event.target.value as ChangeRow['action'],
                addFrom: 'plan',
                limits: {},
              })
            }
          >
            {ACTIONS.map((action) => (
              <option key={action} value={action}>
                {getActionLabel(action)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <BaseButton
          variant="tertiary"
          iconNode={<TrashIcon weight="bold" />}
          label={translate('Remove change')}
          onClick={onRemove}
        />
      </div>
      {row.action === 'resize' && <ResizeFields {...props} />}
      {row.action === 'switch' && <SwitchFields {...props} />}
      {row.action === 'add' && <AddFields {...props} />}
      {row.action === 'remove' && (
        <ResourceSelect
          value={row.resource}
          resources={boundResources}
          onChange={(resource) => onChange({ ...row, resource })}
        />
      )}
      {problem && <FormText>{problem}</FormText>}
    </div>
  );
};
