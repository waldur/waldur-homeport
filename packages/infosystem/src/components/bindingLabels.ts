import { translate } from 'waldur-i18n-runtime';

export const getOriginLabel = (origin: string) =>
  ({
    selector: translate('Selector'),
    manual: translate('By hand'),
  })[origin] ?? origin;

/** "Deployment/api" for an object inside a resource, or "Whole resource". */
export const getScopeLabel = (binding: {
  scope_kind?: string;
  scope_name?: string;
}) =>
  binding.scope_kind || binding.scope_name
    ? [binding.scope_kind, binding.scope_name].filter(Boolean).join('/')
    : translate('Whole resource');
