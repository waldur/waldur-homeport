import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { AppLink } from 'waldur-ui';

import { DrPlanRow, DrPlanStepRow, useDrPlan } from './queries';

/**
 * Where boot order comes from: the depends-on connections between the
 * components, not a level set by hand. Links to them on the Topology tab.
 */
export const BootOrderHint: FC<{ infosystemUuid: string }> = ({
  infosystemUuid,
}) => (
  <span className="text-sm text-tertiary" data-testid="dr-boot-order-hint">
    {translate("Boot order comes from the components' depends-on connections.")}{' '}
    <AppLink
      to="infosystem.topology"
      params={{ infosystem_uuid: infosystemUuid }}
      className="text-brand-secondary hover:underline"
    >
      {translate('Open the connections')}
    </AppLink>
  </span>
);

/** The boot level a recovery starts a component at, as its plan says. */
export const getBootLevel = (
  rows: DrPlanRow[] | undefined,
  component: string,
) => {
  const step = (rows || []).find(
    (row): row is DrPlanStepRow =>
      row.type === 'step' &&
      row.stage === 'boot' &&
      row.components.includes(component),
  );
  return step?.level ?? null;
};

/**
 * "Boot level 2" of a component, in its details, when the recovery plan
 * boots it; nothing otherwise, or while the plan cannot be read.
 */
export const ComponentBootLevel: FC<{
  infosystemUuid: string;
  component: string;
}> = ({ infosystemUuid, component }) => {
  const plan = useDrPlan(infosystemUuid, 'recover');
  const level = getBootLevel(plan.data?.rows, component);
  if (level === null) return null;
  return (
    <p
      className="mb-3 flex flex-wrap items-center gap-x-2 text-sm"
      data-testid="component-boot-level"
    >
      <span className="font-medium text-primary">
        {translate('Boot level {level}', { level })}
      </span>
      <BootOrderHint infosystemUuid={infosystemUuid} />
    </p>
  );
};
