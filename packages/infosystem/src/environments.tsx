import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { EnvironmentKindEnum, infosystemsRetrieve } from 'waldur-js-client';
import { Badge } from 'waldur-ui';

/** The query key of a parent infosystem: the system its environments run. */
export const SYSTEM_QUERY_KEY = 'InfosystemSystem';

const KIND_ORDER: EnvironmentKindEnum[] = [
  'production',
  'staging',
  'test',
  'development',
];

export const getKindLabel = (kind?: EnvironmentKindEnum | string) =>
  ({
    production: translate('Production'),
    staging: translate('Staging'),
    test: translate('Test'),
    development: translate('Development'),
  })[kind as string] ??
  kind ??
  '';

export const getKindOptions = () =>
  KIND_ORDER.map((value) => ({ value, label: getKindLabel(value) }));

const KIND_VARIANTS = {
  production: 'success',
  staging: 'info',
  test: 'warning',
  development: 'neutral',
} as const;

export const EnvironmentKindBadge: FC<{ kind?: string }> = ({ kind }) =>
  kind ? (
    <Badge variant={KIND_VARIANTS[kind] || 'neutral'}>
      {getKindLabel(kind)}
    </Badge>
  ) : null;

/** The infosystem an environment belongs to, with all its environments. */
export const useSystem = (uuid?: string) =>
  useQuery({
    queryKey: [SYSTEM_QUERY_KEY, uuid],
    queryFn: () =>
      infosystemsRetrieve({ path: { uuid } }).then((response) => response.data),
    enabled: Boolean(uuid),
  });
