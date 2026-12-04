import { useMemo } from 'react';

import { useCurrentUser } from './useCurrentUser';

/**
 * A micro-app's settings: what the operator may set for the app, declared in
 * its package.json (`waldur.settings`) and listed in micro-apps.json, so the
 * admin page can offer them. The operator's values reach the app through
 * /users/me/ `micro_app_config`; a setting left out takes its default.
 */
export type MicroAppSettingType =
  | 'boolean'
  | 'string'
  | 'number'
  /** Free text values. */
  | 'string_list'
  /** Offering uuids. */
  | 'offering_list'
  /** Offering types, such as "OpenStack.Instance". */
  | 'offering_type_list';

export type MicroAppSettingValue = boolean | string | number | string[];

export interface MicroAppSettingDeclaration {
  key: string;
  type: MicroAppSettingType;
  label: string;
  description?: string;
  default?: MicroAppSettingValue | null;
}

const LIST_TYPES: MicroAppSettingType[] = [
  'string_list',
  'offering_list',
  'offering_type_list',
];

export const isListSetting = (type: MicroAppSettingType) =>
  LIST_TYPES.includes(type);

const emptyOf = (type: MicroAppSettingType): MicroAppSettingValue =>
  isListSetting(type)
    ? []
    : type === 'boolean'
      ? false
      : type === 'number'
        ? 0
        : '';

/** Whether `value` is one a setting of `type` takes. */
export const fitsSetting = (type: MicroAppSettingType, value: unknown) => {
  if (isListSetting(type)) {
    return (
      Array.isArray(value) && value.every((item) => typeof item === 'string')
    );
  }
  if (type === 'number') {
    return typeof value === 'number' && Number.isFinite(value);
  }
  return typeof value === (type === 'boolean' ? 'boolean' : 'string');
};

/**
 * Every declared setting with its value: the operator's where it is one the
 * setting takes, else the declared default.
 */
export const resolveMicroAppConfig = (
  declared: MicroAppSettingDeclaration[],
  values?: Record<string, unknown>,
): Record<string, MicroAppSettingValue> =>
  Object.fromEntries(
    declared.map((setting) => {
      const value = values?.[setting.key];
      const fallback = setting.default ?? emptyOf(setting.type);
      return [
        setting.key,
        value !== undefined && fitsSetting(setting.type, value)
          ? (value as MicroAppSettingValue)
          : fallback,
      ];
    }),
  );

/**
 * The app's settings with the operator's values for this user. Called
 * inside <AppShell>; until /users/me/ answers, the defaults.
 */
export const useMicroAppConfig = (
  appName: string,
  declared: MicroAppSettingDeclaration[],
) => {
  const user = useCurrentUser();
  const values = user?.microAppConfig?.[appName];
  return useMemo(
    () => resolveMicroAppConfig(declared, values),
    [declared, values],
  );
};
