import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';

let evaluatorRolesHref: ((callUuid: string) => string) | undefined;

/**
 * Where a call's evaluator roles are managed: the portal's Evaluator roles
 * tab, or the Call designer's page. The step settings link to it.
 */
export const setEvaluatorRolesHref = (href: (callUuid: string) => string) => {
  evaluatorRolesHref = href;
};

export const hasEvaluatorRolesLink = () => Boolean(evaluatorRolesHref);

/**
 * Opens the call's evaluator roles in a new tab, so the step being edited
 * keeps its changes. Nothing until a page has said where they are.
 */
export const EvaluatorRolesLink = ({ callUuid }: { callUuid: string }) =>
  evaluatorRolesHref && callUuid ? (
    <a
      href={evaluatorRolesHref(callUuid)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-semibold text-brand"
    >
      {translate('Manage evaluator roles')}
      <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
    </a>
  ) : null;
