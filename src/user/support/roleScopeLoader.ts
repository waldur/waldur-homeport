import { grantScopeLoaders } from '@/user/affiliations/grantScopeLoaders';

import { getScopeTypeLabel, ROLE_FILTER_SCOPE_TYPES } from './utils';

export interface RoleScopeOption {
  uuid: string;
  name: string;
  scope_type: string;
}

type ScopeType = (typeof ROLE_FILTER_SCOPE_TYPES)[number];

/**
 * Searches calls, organizations and projects at once for the Scope filter.
 * Each type keeps its own pages: the next page asks only the types that
 * still have more.
 */
export const loadRoleScopeOptions = async (
  query: string,
  prevOptions: RoleScopeOption[],
  additional?: { page: number; types?: ScopeType[] },
) => {
  const page = additional?.page ?? 1;
  const types = additional?.types ?? [...ROLE_FILTER_SCOPE_TYPES];
  const results = await Promise.all(
    types.map(async (type) => {
      const result = await grantScopeLoaders[type](
        query,
        (prevOptions ?? []).filter((option) => option.scope_type === type),
        { page },
      );
      return { type, result };
    }),
  );
  const options: RoleScopeOption[] = results.flatMap(({ type, result }) =>
    result.options.map((option: { uuid: string; name: string }) => ({
      uuid: option.uuid,
      name: option.name,
      scope_type: type,
    })),
  );
  const remaining = results
    .filter(({ result }) => result.hasMore)
    .map(({ type }) => type);
  return {
    options,
    hasMore: remaining.length > 0,
    additional: { page: page + 1, types: remaining },
  };
};

export const formatRoleScopeOption = (option: RoleScopeOption) =>
  option ? `${getScopeTypeLabel(option.scope_type)}: ${option.name}` : '';
