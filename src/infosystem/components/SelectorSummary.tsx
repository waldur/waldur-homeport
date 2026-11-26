import { FC } from 'react';
import { Component } from 'waldur-js-client';

import { formatLocalePercent } from '@/core/formatNumber';
import { translate } from '@/i18n';

import { useOfferingPlans, usePlanInfo, useProjectName } from '../hooks';
import { describeSelector } from '../utils';

import { DetailsHiddenNote } from './DetailsHiddenNote';

const PlannedSummary: FC<{ planUuid: string }> = ({ planUuid }) => {
  const { data } = usePlanInfo(planUuid);
  return (
    <>
      {translate('Plan: {name}', {
        name: data ? `${data.offering_name} / ${data.plan_name}` : planUuid,
      })}
    </>
  );
};

const DeclaredSummary: FC<{ declared: Record<string, unknown> }> = ({
  declared,
}) => {
  const parts: string[] = [];
  if (declared.availability !== undefined && declared.availability !== null) {
    parts.push(
      translate('Availability: {value}', {
        value: formatLocalePercent(Number(declared.availability), {
          maximumFractionDigits: 3,
        }),
      }),
    );
  }
  if (declared.window) {
    parts.push(
      translate('Window: {window}', { window: String(declared.window) }),
    );
  }
  if (declared.jurisdiction) {
    parts.push(
      translate('Jurisdiction: {value}', {
        value: String(declared.jurisdiction),
      }),
    );
  }
  return <>{parts.length ? parts.join(', ') : translate('Nothing declared')}</>;
};

const ResourceSelectorSummary: FC<{ selector: Record<string, unknown> }> = ({
  selector,
}) => {
  const offering = useOfferingPlans(selector.offering_uuid as string);
  const plan = (offering.data?.plans || []).find(
    (item) => item.uuid === selector.plan_uuid,
  );
  const project = useProjectName(selector.project_uuid as string);
  return (
    <>
      {describeSelector(selector, {
        offering: offering.data?.name,
        plan: plan?.name,
        project: project.data,
      }).join(', ')}
    </>
  );
};

/** What decides the resources of a component, in one line. */
export const SelectorSummary: FC<{ component: Component }> = ({
  component,
}) => {
  // A project member is not told what a component reaching outside their
  // projects connects to.
  if (component.details_hidden) return <DetailsHiddenNote />;
  if (component.kind === 'planned') {
    return component.intended_plan ? (
      <PlannedSummary planUuid={component.intended_plan} />
    ) : null;
  }
  if (component.kind === 'external') {
    return <DeclaredSummary declared={component.declared || {}} />;
  }
  const selector = component.selector || {};
  if (selector.type === 'resource') {
    return <ResourceSelectorSummary selector={selector} />;
  }
  return (
    <>{describeSelector(selector).join(', ') || translate('No selector')}</>
  );
};
