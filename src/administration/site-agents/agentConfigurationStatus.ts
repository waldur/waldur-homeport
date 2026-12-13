import {
  AgentConfigurationDriftItem,
  AgentConfigurationStatus,
} from 'waldur-js-client';

import { translate } from '@/i18n';

/** The first characters of a configuration version, as the agent logs it. */
export const shortVersion = (version?: string | null) =>
  version ? version.slice(0, 12) : '';

const getSectionLabel = (section: string): string =>
  ({
    offering: translate('Offering'),
    role: translate('Role'),
    setting: translate('Setting'),
    backend_setting: translate('Backend setting'),
    component: translate('Component'),
    policy: translate('Periodic usage policy'),
  })[section] ?? section;

const getChangeLabel = (change: string): string =>
  ({
    added: translate('added'),
    removed: translate('removed'),
    changed: translate('changed'),
  })[change] ?? change;

/**
 * One change as a line: what changed and how, never a value. A role names
 * the backend the agent runs and the one Waldur serves; a component, the
 * fields that changed.
 */
export const describeChange = (item: AgentConfigurationDriftItem): string => {
  const what = item.key
    ? `${getSectionLabel(item.section)} ${item.key}`
    : getSectionLabel(item.section);
  if (item.section === 'role' && (item.old_backend || item.new_backend)) {
    return translate('{what}: {old} → {new}', {
      what,
      old: item.old_backend || translate('off'),
      new: item.new_backend || translate('off'),
    });
  }
  const how = getChangeLabel(item.change);
  if (item.fields?.length) {
    return translate('{what} {how} ({fields})', {
      what,
      how,
      fields: item.fields.join(', '),
    });
  }
  return `${what} ${how}`;
};

export const needsRestart = (statuses?: AgentConfigurationStatus[]) =>
  Boolean(statuses?.some((status) => status.restart_needed));
