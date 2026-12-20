import { AgentHealthProblemEnum, DeliveryProblemEnum } from 'waldur-js-client';

import { translate } from '@/i18n';

/** What a site agent did not carry out for a resource, as a short label. */
export const getDeliveryProblemLabel = (problem: DeliveryProblemEnum) =>
  ({
    flags_not_applied: translate('Not applied on the backend'),
    never_confirmed: translate('Not confirmed by the site agent'),
  })[problem] ?? problem;

/** Why an agent cannot be relied on to recover what it missed. */
export const getAgentProblemLabel = (problem: AgentHealthProblemEnum) =>
  ({
    outdated: translate('Outdated'),
    silent: translate('Silent'),
    unknown_version: translate('Unknown version'),
  })[problem] ?? problem;

/** What an agent mark means for the person reading it. */
export const getAgentProblemDetail = (problem: AgentHealthProblemEnum) =>
  ({
    outdated: translate(
      'Upgrade the agent: older releases do not re-apply a pause they missed.',
    ),
    silent: translate('Not heard from for over an hour.'),
    unknown_version: translate(
      'The agent reported no version that can be read.',
    ),
  })[problem] ?? problem;
