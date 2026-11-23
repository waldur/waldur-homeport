import { useRouter } from '@uirouter/react';
import { FC, useCallback, useMemo } from 'react';
import { Infosystem } from 'waldur-js-client';

import { PublicDashboardHero } from '@/dashboard/hero/PublicDashboardHero';
import { translate } from '@/i18n';
import { getItemAbbreviation } from '@/navigation/workspace/context-selector/utils';
import { ProjectLink } from '@/project/ProjectLink';
import { ActionsDropdown } from '@/table/ActionsDropdown';

import {
  InfosystemStateBadge,
  useInfosystemActions,
} from '../InfosystemsTable';

/**
 * Where the infosystem lives, beyond what the breadcrumb already says: its
 * project, or the whole organization when it has none.
 */
const InfosystemScope: FC<{ infosystem: Infosystem }> = ({ infosystem }) =>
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

/** The infosystem's card, drawn as the project page draws a project's. */
export const InfosystemProfile: FC<{
  infosystem: Infosystem;
  refetch(): void;
}> = ({ infosystem, refetch }) => {
  const router = useRouter();
  const actions = useInfosystemActions(infosystem.customer);
  const abbreviation = useMemo(
    () => getItemAbbreviation(infosystem),
    [infosystem],
  );
  const backToList = useCallback(
    () => router.stateService.go('infosystems'),
    [router],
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
            <span>{infosystem.name}</span>
            <InfosystemStateBadge state={infosystem.state} />
          </h3>
          <InfosystemScope infosystem={infosystem} />
        </div>
      }
      actions={
        actions.length > 0 ? (
          <ActionsDropdown
            row={infosystem}
            refetch={refetch}
            data={{ onDeleted: backToList }}
            actions={actions}
          />
        ) : undefined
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
