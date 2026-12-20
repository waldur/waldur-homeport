import { FC } from 'react';
import { OrderAward } from 'waldur-js-client';

import { Link } from '@/core/Link';
import { formatJsxTemplate, translate } from '@/i18n';
import { OFFERING_TEAM_PROPOSAL_STATE } from '@/proposals/proposal/proposalView';

/** "From call X, proposal Y", the proposal linked where the viewer may open it. */
export const OrderAwardSource: FC<{
  award: OrderAward;
  /** Opened from a provider's pages: the proposal keeps that provider's view. */
  providerUuid?: string;
}> = ({ award, providerUuid }) => (
  <>
    {translate(
      'From call {call}, proposal {proposal}',
      {
        call: (
          <Link
            state="public-call.details"
            params={{ call_uuid: award.call_uuid }}
            label={award.call_name}
          />
        ),
        proposal: award.can_read ? (
          <Link
            {...(providerUuid
              ? {
                  state: OFFERING_TEAM_PROPOSAL_STATE,
                  params: {
                    uuid: providerUuid,
                    proposal_uuid: award.proposal_uuid,
                  },
                }
              : {
                  state: 'proposals.manage-proposal',
                  params: { proposal_uuid: award.proposal_uuid },
                })}
            label={award.proposal_name}
          />
        ) : (
          <b>{award.proposal_name}</b>
        ),
      },
      formatJsxTemplate,
    )}
    {award.round_name ? (
      <span className="text-quaternary"> ({award.round_name})</span>
    ) : null}
  </>
);
