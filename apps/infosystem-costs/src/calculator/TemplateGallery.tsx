import {
  ArrowRightIcon,
  CheckCircleIcon,
  InfoIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { FC, ReactNode, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { getRoleLabel, RoleIcon } from 'waldur-infosystem';
import { InfosystemTemplate, TemplateComponent } from 'waldur-js-client';
import { BaseButton, cn } from 'waldur-ui';

import { CUSTOM } from './draft';

/** How many functions a tier shows before it says how many more there are. */
const TIER_LIMIT = 3;

/**
 * The template's functions in tiers, by the longest chain of connections
 * that leads to each: what callers reach first on the left, what the others
 * depend on to the right. A loop in the connections stops at the size of
 * the template.
 */
export const getTiers = (
  template: InfosystemTemplate,
): TemplateComponent[][] => {
  const components = template.components || [];
  const names = new Set(components.map((component) => component.name));
  const edges = (template.dependencies || []).filter(
    (dependency) =>
      names.has(dependency.from_component) &&
      names.has(dependency.to_component) &&
      dependency.from_component !== dependency.to_component,
  );
  const tier: Record<string, number> = Object.fromEntries(
    components.map((component) => [component.name, 0]),
  );
  for (let pass = 0; pass < components.length; pass++) {
    let changed = false;
    for (const edge of edges) {
      const next = tier[edge.from_component] + 1;
      if (next > tier[edge.to_component] && next < components.length) {
        tier[edge.to_component] = next;
        changed = true;
      }
    }
    if (!changed) break;
  }
  const tiers: TemplateComponent[][] = [];
  for (const component of components) {
    (tiers[tier[component.name]] ||= []).push(component);
  }
  return tiers.filter(Boolean);
};

const FunctionChip: FC<{ component: TemplateComponent }> = ({ component }) => (
  <span
    className="flex max-w-32 items-center gap-1 rounded-md border border-secondary bg-card px-1.5 py-0.5 text-xs text-secondary"
    title={`${component.name} · ${getRoleLabel(component.role)}`}
  >
    <RoleIcon role={component.role} className="shrink-0 text-brand" />
    <span className="truncate">{component.name}</span>
    {(component.count ?? 1) > 1 && (
      <span className="shrink-0 text-tertiary">×{component.count}</span>
    )}
  </span>
);

/** A small picture of the template: its functions, tier by tier. */
const TopologyThumbnail: FC<{ template: InfosystemTemplate }> = ({
  template,
}) => {
  const tiers = useMemo(() => getTiers(template), [template]);
  return (
    <div
      className="flex min-h-24 items-center justify-center gap-2 overflow-hidden rounded-md bg-secondary p-3"
      aria-hidden
    >
      {tiers.map((components, index) => (
        <div key={index} className="flex items-center gap-2 min-w-0">
          {index > 0 && (
            <ArrowRightIcon
              className="shrink-0 text-quaternary"
              weight="bold"
            />
          )}
          <div className="flex min-w-0 flex-col items-start gap-1">
            {components.slice(0, TIER_LIMIT).map((component) => (
              <FunctionChip key={component.name} component={component} />
            ))}
            {components.length > TIER_LIMIT && (
              <span className="text-xs text-tertiary">
                {translate('+{count} more', {
                  count: components.length - TIER_LIMIT,
                })}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * One option of a set shown as cards: a native radio, so the arrow keys
 * move between them, with a picture and words. Actions sit outside the
 * radio's label, so pressing one does not choose the card.
 */
export const ChoiceCard: FC<{
  name: string;
  value: string;
  selected: boolean;
  onChange(value: string): void;
  picture?: ReactNode;
  title: string;
  description?: string;
  facts?: string;
  footer?: ReactNode;
  actions?: ReactNode;
  dashed?: boolean;
}> = ({
  name,
  value,
  selected,
  onChange,
  picture,
  title,
  description,
  facts,
  footer,
  actions,
  dashed,
}) => (
  <div
    className={cn(
      'relative flex flex-col gap-3 rounded-lg border bg-card p-3 transition-colors',
      'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand',
      selected
        ? 'border-brand shadow-[inset_0_0_0_1px_var(--border-brand)]'
        : 'border-secondary hover:border-brand-subtle',
      dashed && !selected && 'border-dashed',
    )}
    data-testid="choice-card"
  >
    <label className="flex flex-1 cursor-pointer flex-col gap-3">
      <input
        type="radio"
        name={name}
        value={value}
        checked={selected}
        onChange={() => onChange(value)}
        className="sr-only"
      />
      {selected && (
        <CheckCircleIcon
          weight="fill"
          className="absolute end-2 top-2 size-5 text-brand"
          aria-hidden
        />
      )}
      {picture}
      <span className="flex flex-1 flex-col gap-1 pe-6">
        <span className="font-semibold text-primary">{title}</span>
        {description && (
          <span className="line-clamp-3 text-sm text-tertiary">
            {description}
          </span>
        )}
        {facts && <span className="text-xs text-tertiary">{facts}</span>}
      </span>
    </label>
    {(footer || actions) && (
      <div className="flex items-end justify-between gap-2 border-t border-secondary pt-2 text-sm">
        <div className="min-w-0">{footer}</div>
        {actions}
      </div>
    )}
  </div>
);

/**
 * The starting points of the calculator side by side: each published
 * template with a picture of its functions, what it is for and what its
 * production costs, and the user's own functions.
 */
export const TemplateGallery: FC<{
  templates: InfosystemTemplate[];
  value: string;
  onChange(value: string): void;
  /** The template's price, shown under its card. */
  renderPrice(template: InfosystemTemplate): ReactNode;
  onDetails(template: InfosystemTemplate): void;
}> = ({ templates, value, onChange, renderPrice, onDetails }) => (
  <fieldset className="flex flex-col gap-2">
    <legend className="mb-2 font-semibold text-primary">
      {translate('Starting point')}
    </legend>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {templates.map((template) => (
        <ChoiceCard
          key={template.uuid}
          name="calculator-template"
          value={template.uuid}
          selected={value === template.uuid}
          onChange={onChange}
          picture={<TopologyThumbnail template={template} />}
          title={template.name}
          description={template.description}
          facts={[
            translate('{count} functions', {
              count: template.components?.length || 0,
            }),
            translate('{count} connections', {
              count: template.dependencies?.length || 0,
            }),
          ].join(' · ')}
          footer={renderPrice(template)}
          actions={
            <BaseButton
              variant="tertiary"
              size="sm"
              label={translate('Details')}
              aria-label={translate('Details of {name}', {
                name: template.name,
              })}
              iconNode={<InfoIcon weight="bold" />}
              onClick={() => onDetails(template)}
            />
          }
        />
      ))}
      <ChoiceCard
        name="calculator-template"
        value={CUSTOM}
        selected={value === CUSTOM}
        onChange={onChange}
        dashed
        picture={
          <div
            className="flex min-h-24 items-center justify-center rounded-md bg-secondary text-tertiary"
            aria-hidden
          >
            <PlusIcon weight="bold" className="size-8" />
          </div>
        }
        title={translate('Your own functions')}
        description={translate(
          'Start from an empty list and add the functions you need, each sized in the components of its category.',
        )}
      />
    </div>
  </fieldset>
);
