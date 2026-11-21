import type {
  ComponentRequest,
  ComponentRoleEnum,
  ComponentSuggestion,
  Discovery,
} from 'waldur-js-client';
import {
  infosystemComponentsBind,
  infosystemComponentsCreate,
} from 'waldur-js-client';

import { translate } from '@/i18n';

import { getRoleOptions } from '../utils';

/** One suggestion as the picker edits it: chosen or not, renamed, re-roled. */
export interface SuggestionRow {
  key: string;
  selected: boolean;
  name: string;
  role: ComponentRoleEnum;
  suggestion: ComponentSuggestion;
}

const toRole = (role: string): ComponentRoleEnum =>
  getRoleOptions().some((option) => option.value === role)
    ? (role as ComponentRoleEnum)
    : 'other';

/** Every suggestion, chosen by default: discovery is what the user asked for. */
export const toSuggestionRows = (discovery?: Discovery): SuggestionRow[] =>
  (discovery?.suggestions || []).map((suggestion, index) => ({
    key: `${suggestion.offering_uuid}-${suggestion.name}-${index}`,
    selected: true,
    name: suggestion.name,
    role: toRole(suggestion.role),
    suggestion,
  }));

const isManualSuggestion = (suggestion: ComponentSuggestion) =>
  suggestion.selector?.type === 'manual';

/**
 * How a suggestion finds its resources, in words: "Name matches etax-web-* on
 * Virtual machine", or "Bound by hand: etax-web-1, etax-web-2" when no name
 * pattern would match exactly its group.
 */
export const describeSuggestionSelector = (suggestion: ComponentSuggestion) => {
  if (isManualSuggestion(suggestion)) {
    return translate('Bound by hand: {names}', {
      names: suggestion.resources.map((resource) => resource.name).join(', '),
    });
  }
  const glob = suggestion.selector?.name_glob as string | undefined;
  return glob
    ? translate('Name matches {glob} on {offering}', {
        glob,
        offering: suggestion.offering_name,
      })
    : translate('Every resource of {offering}', {
        offering: suggestion.offering_name,
      });
};

/** The request that creates a suggested component in an infosystem. */
export const toComponentRequest = (
  row: SuggestionRow,
  infosystemUuid: string,
): ComponentRequest => ({
  infosystem: infosystemUuid,
  name: row.name.trim() || row.suggestion.name,
  role: row.role,
  kind: 'bound',
  selector: isManualSuggestion(row.suggestion)
    ? { type: 'manual' }
    : row.suggestion.selector,
  expected_min: row.suggestion.expected_min,
  expected_max: row.suggestion.expected_max,
});

export interface ComponentResult {
  key: string;
  name: string;
  status: 'pending' | 'done' | 'failed';
  /** Resources a manual component could not bind, by name. */
  unbound: string[];
  error?: unknown;
}

export const getSelectedRows = (rows: SuggestionRow[] | undefined) =>
  (rows || []).filter((row) => row.selected);

/**
 * Creates the chosen components one after another, binding the resources of
 * a manual one by hand. A failure is recorded and the rest go on: the
 * infosystem exists either way, and what did not work can be added later.
 */
export const createSuggestedComponents = async (
  infosystemUuid: string,
  rows: SuggestionRow[],
  onProgress?: (results: ComponentResult[]) => void,
): Promise<ComponentResult[]> => {
  const results: ComponentResult[] = rows.map((row) => ({
    key: row.key,
    name: row.name.trim() || row.suggestion.name,
    status: 'pending',
    unbound: [],
  }));
  const report = () => onProgress?.(results.map((result) => ({ ...result })));
  report();
  for (const [index, row] of rows.entries()) {
    const result = results[index];
    try {
      const { data: component } = await infosystemComponentsCreate({
        body: toComponentRequest(row, infosystemUuid),
      });
      if (isManualSuggestion(row.suggestion)) {
        for (const resource of row.suggestion.resources) {
          try {
            await infosystemComponentsBind({
              path: { uuid: component.uuid },
              body: { resource: resource.uuid },
            });
          } catch {
            result.unbound.push(resource.name);
          }
        }
      }
      result.status = result.unbound.length ? 'failed' : 'done';
    } catch (error) {
      result.status = 'failed';
      result.error = error;
    }
    report();
  }
  return results;
};
