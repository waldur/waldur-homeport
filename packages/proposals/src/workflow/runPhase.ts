import { translate } from 'waldur-i18n-runtime';
import { ProposalRun } from 'waldur-js-client';

/** What a step after the award belongs to. */
export const runPhaseLabel = (phase: ProposalRun['phase']): string =>
  phase === 'closing'
    ? translate('Final report')
    : phase === 'extension'
      ? translate('Extension request')
      : phase;
