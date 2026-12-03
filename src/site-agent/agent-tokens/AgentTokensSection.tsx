import { FC, useMemo } from 'react';

import { PropertyCard } from 'waldur-ui';

import { translate } from '@/i18n';
import { useUser } from '@/workspace/hooks';

import { ServiceAccountTokensTable } from './ServiceAccountTokensTable';

/** The id of an offering's agent tokens table, to refresh it from elsewhere. */
export const getOfferingAgentTokensTable = (offeringUuid: string) =>
  `offering-agent-tokens-${offeringUuid}`;

interface AgentTokensSectionProps {
  offering: { uuid: string; name: string };
}

/**
 * The tokens of the dedicated agent users serving this offering, with
 * Rotate and Revoke. They belong to those users, not to the staff member who
 * created them, so this is where staff find them again.
 */
export const AgentTokensSection: FC<AgentTokensSectionProps> = ({
  offering,
}) => {
  // The endpoint is staff-only.
  const isStaff = !!useUser()?.is_staff;
  const filter = useMemo(
    () => ({ scope_type: 'offering', scope_uuid: offering.uuid }),
    [offering.uuid],
  );
  if (!isStaff) return null;
  return (
    <PropertyCard
      bordered
      title={translate('Agent tokens')}
      description={translate(
        'Tokens of the dedicated agent users that serve this offering. Rotating one shows the new secret and its site agent configuration once.',
      )}
      className="mb-5.5"
    >
      <ServiceAccountTokensTable
        table={getOfferingAgentTokensTable(offering.uuid)}
        filter={filter}
        embedded
        offering={offering}
      />
    </PropertyCard>
  );
};
