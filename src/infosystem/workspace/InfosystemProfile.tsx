import { FC, useMemo } from 'react';
import { InfosystemEnvironment } from 'waldur-js-client';

import { Link } from '@/core/Link';
import { PublicDashboardHero } from '@/dashboard/hero/PublicDashboardHero';
import { translate } from '@/i18n';
import { getItemAbbreviation } from '@/navigation/workspace/context-selector/utils';
import { ProjectLink } from '@/project/ProjectLink';

import { EnvironmentKindBadge } from '../environments';
import { InfosystemStateBadge } from '../InfosystemsTable';

/**
 * Where the infosystem lives, beyond what the breadcrumb already says: its
 * project, or the whole organization when it has none.
 */
const InfosystemScope: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) =>
  infosystem.project ? (
    <div className="flex flex-wrap items-center gap-1 text-sm text-tertiary">
      <span>{translate('Project:')}</span>
      <ProjectLink
        row={{
          uuid: infosystem.project,
          name: infosystem.project_name,
          customer_uuid: infosystem.customer,
        }}
      />
    </div>
  ) : (
    <div className="text-sm text-tertiary">
      {translate('Whole organization')}
    </div>
  );

/**
 * The infosystem's card, drawn as the project page draws a project's. It has
 * no actions: the details are changed and the infosystem deleted on the Edit
 * view, and components are discovered from the Components tab.
 */
export const InfosystemProfile: FC<{ infosystem: InfosystemEnvironment }> = ({
  infosystem,
}) => {
  const abbreviation = useMemo(
    () => getItemAbbreviation(infosystem),
    [infosystem],
  );
  const hasDetails = Boolean(infosystem.external_ref || infosystem.description);
  return (
    <PublicDashboardHero
      hideQuickSection
      logoAlt={abbreviation}
      logoCircle
      cardBordered
      title={
        <div>
          <h3 className="mb-1 flex items-center flex-wrap gap-1.5">
            <Link
              state="infosystem-system.dashboard"
              params={{ uuid: infosystem.infosystem }}
              label={infosystem.infosystem_name}
            />
            <span className="text-tertiary" aria-hidden>
              ›
            </span>
            <span>{infosystem.name}</span>
            <EnvironmentKindBadge kind={infosystem.kind} />
            <InfosystemStateBadge state={infosystem.state} />
          </h3>
          <InfosystemScope infosystem={infosystem} />
        </div>
      }
    >
      {hasDetails && (
        <div className="flex flex-col gap-1 text-sm">
          {infosystem.external_ref && (
            <span className="text-tertiary">
              {translate('External reference: {ref}', {
                ref: infosystem.external_ref,
              })}
            </span>
          )}
          {infosystem.description && (
            <p className="mb-0">{infosystem.description}</p>
          )}
        </div>
      )}
    </PublicDashboardHero>
  );
};
