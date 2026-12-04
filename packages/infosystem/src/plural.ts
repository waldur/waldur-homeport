import { translate } from 'waldur-i18n-runtime';

/*
 * Counted nouns of the infosystem pages. translate() has no plural forms, so
 * each count picks its own message: one for 1, one for every other number.
 */

export const formatResourceCount = (count: number) =>
  count === 1
    ? translate('1 resource')
    : translate('{count} resources', { count });

export const formatComponentCount = (count: number) =>
  count === 1
    ? translate('1 component')
    : translate('{count} components', { count });

export const formatChangeCount = (count: number) =>
  count === 1 ? translate('1 change') : translate('{count} changes', { count });

export const formatLikelyConnectionCount = (count: number) =>
  count === 1
    ? translate('1 likely connection')
    : translate('{count} likely connections', { count });

/** After a count of likely connections: "3 weak ones". */
export const formatWeakOnesCount = (count: number) =>
  count === 1
    ? translate('1 weak one')
    : translate('{count} weak ones', { count });

/** Who a recovery gate needs: "1 person", "3 different people". */
export const formatPeopleCount = (count: number) =>
  count === 1
    ? translate('1 person')
    : translate('{count} different people', { count });

export const formatApproverCount = (count: number) =>
  count === 1
    ? translate('1 DR approver')
    : translate('{count} DR approvers', { count });

export const formatApprovalsFromApprovers = (count: number) =>
  count === 1
    ? translate('1 approval from a DR approver')
    : translate('{count} approvals from DR approvers', { count });

export const formatConfirmationsEachOf = (count: number, names: string) =>
  count === 1
    ? translate('1 confirmation each of {names}', { names })
    : translate('{count} confirmations each of {names}', { count, names });

export const formatMoreApprovalsNeeded = (count: number) =>
  count === 1
    ? translate('1 more approval needed')
    : translate('{count} more approvals needed', { count });

export const formatMoreConfirmationsNeeded = (count: number) =>
  count === 1
    ? translate('1 more confirmation needed')
    : translate('{count} more confirmations needed', { count });

export const formatWaitsForApprovals = (count: number) =>
  count === 1
    ? translate('Waits for 1 approval')
    : translate('Waits for {count} approvals', { count });

export const formatWaitsForConfirmations = (count: number) =>
  count === 1
    ? translate('Waits for 1 confirmation')
    : translate('Waits for {count} confirmations', { count });
