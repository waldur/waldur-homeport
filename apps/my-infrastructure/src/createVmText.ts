import { translate } from 'waldur-i18n-runtime';

import { formatGb } from './format';
import { quotaImpact } from './pricing';

/**
 * Under the size: what it costs (a price only when the VM offering has one;
 * a VM on a compute quota is billed as part of the quota) and what it takes
 * of the quota, or why it does not fit.
 */
export const sizeHint = ({
  impact,
  quotaName,
  price,
}: {
  impact?: ReturnType<typeof quotaImpact>;
  quotaName?: string;
  price?: { amount?: string; unit?: string };
}) => {
  const quota = quotaName ?? translate('the compute quota');
  if (impact && !impact.fits) {
    return impact.short === 'ram'
      ? translate('Too big for {quota}: only {free} of RAM left.', {
          quota,
          free: formatGb(Math.max(0, impact.ram.limit - impact.ram.used)),
        })
      : translate('Too big for {quota}: only {free} vCPU left.', {
          quota,
          free: Math.max(0, impact.cores.limit - impact.cores.used),
        });
  }
  const cost = price?.amount
    ? translate('{amount} per {unit}.', {
        amount: price.amount,
        unit: price.unit ?? translate('month'),
      })
    : translate('No extra charge: billed as part of {quota}.', { quota });
  const use =
    impact?.cores.limit !== undefined
      ? translate('{quota} goes from {used} to {after} of {limit} vCPU.', {
          quota,
          used: impact.cores.used,
          after: impact.cores.after,
          limit: impact.cores.limit,
        })
      : '';
  return [cost, use].filter(Boolean).join(' ');
};

/** Beside the buttons: whether this request waits for someone, and who. */
export const approvalRuleText = ({
  skipsApproval,
  approvers,
  projectName,
}: {
  skipsApproval: boolean;
  approvers: string;
  projectName: string;
}) => {
  if (skipsApproval) {
    return translate('It is created right away.');
  }
  return approvers
    ? translate(
        '{names} approves new VMs in {project}; nothing is created until then.',
        { names: approvers, project: projectName },
      )
    : translate('It needs approval before it is created.');
};

/** The banner while a request waits: who to ask, and whose move it is. */
export const waitingForApprovalText = ({
  approvers,
  isRequester,
  atApproval,
  canWithdraw = true,
}: {
  approvers: string;
  isRequester: boolean;
  atApproval: boolean;
  /** False when the person who asked cannot withdraw it themselves. */
  canWithdraw?: boolean;
}) => {
  const nothingYet = translate('Nothing is created or billed until then.');
  if (!atApproval) {
    return nothingYet;
  }
  if (!approvers) {
    return translate(
      'Someone who approves orders in this organisation has to approve it. Nothing is created or billed until then.',
    );
  }
  if (isRequester && !canWithdraw) {
    return translate(
      '{names} can approve it; ask them if it is urgent, or to decline it if you no longer need it. {rest}',
      { names: approvers, rest: nothingYet },
    );
  }
  return isRequester
    ? translate('{names} can approve it; ask them if it is urgent. {rest}', {
        names: approvers,
        rest: nothingYet,
      })
    : translate(
        'Only {names} can approve it: there is nothing for you to do here. {rest}',
        { names: approvers, rest: nothingYet },
      );
};
