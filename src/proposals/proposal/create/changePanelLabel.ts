import { ProposalFieldLabels } from 'waldur-js-client';

import { translate } from '@/i18n';

/** The action moving a proposal to another panel, in the call's own words. */
export const changePanelLabel = (labels?: ProposalFieldLabels) =>
  labels?.panel
    ? translate('Change {label}', { label: labels.panel })
    : translate('Change panel');
