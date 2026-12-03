import { debounce } from 'es-toolkit';
import { translate } from 'waldur-i18n-runtime';
import { projectsList } from 'waldur-js-client';

import { coreSetting, ProjectCreateConfig } from './config';

const nameRule = (config: ProjectCreateConfig) => ({
  regex: coreSetting<string>(config, 'PROJECT_NAME_REGEX') || '',
  message:
    coreSetting<string>(config, 'PROJECT_NAME_REGEX_ERROR_MESSAGE') || '',
});

/** A hint for the configured project-name pattern, or undefined when no
 * restriction is set. Shown as a tooltip on the project name field. */
export const getProjectNameRestrictionHint = (
  config: ProjectCreateConfig,
): string | undefined => {
  const { regex, message } = nameRule(config);
  if (!regex) {
    return undefined;
  }
  return (
    message ||
    translate('Project name must match the pattern: {pattern}', {
      pattern: regex,
    })
  );
};

/**
 * Mirrors the backend's PROJECT_NAME_REGEX check (a full-string match) for
 * immediate feedback. An invalid pattern is an admin misconfiguration and is
 * skipped, as the backend skips it. A proposal name becomes part of a
 * project name, so the proposal form holds it to the same pattern.
 */
export const checkProjectNameRegex = (
  value: string,
  config: ProjectCreateConfig,
) => {
  const { regex, message } = nameRule(config);
  if (!regex) {
    return undefined;
  }
  try {
    if (!new RegExp(`^(?:${regex})$`).test(value)) {
      return (
        message ||
        translate('Project name does not match the required pattern.')
      );
    }
  } catch {
    // Invalid regex configured; leave enforcement to the backend.
  }
  return undefined;
};

const checkPattern = (value: string, config: ProjectCreateConfig) => {
  if (!value) {
    return translate('Name is required field.');
  }
  const length = value.trim().length;
  if (length < 3) {
    return translate('Name should contain at least 3 symbols.');
  }
  if (length > 500) {
    return translate('Must be 500 characters or less.');
  }
  return checkProjectNameRegex(value, config);
};

// State for debounced validation
let pendingResolve: ((result: string | undefined) => void) | null = null;

const debouncedCheckDuplicate = debounce(
  async (
    value: string,
    customerUuid: string,
    projectUuid: string | undefined,
    resolve: (result: string | undefined) => void,
  ) => {
    // Only proceed if this is still the pending validation
    if (pendingResolve !== resolve) {
      resolve(undefined);
      return;
    }
    try {
      const response = await projectsList({
        query: { name: value, customer: [customerUuid] },
      });
      const exactMatch = response.data.find(
        (project) => project.name === value && project.uuid !== projectUuid,
      );
      resolve(
        exactMatch
          ? translate('Name is duplicated. Choose other name.')
          : undefined,
      );
    } catch {
      resolve(undefined);
    } finally {
      if (pendingResolve === resolve) {
        pendingResolve = null;
      }
    }
  },
  500,
);

const checkDuplicate = (
  value: string,
  props: { customer?: { uuid?: string }; project_uuid?: string },
): Promise<string | undefined> =>
  new Promise((resolve) => {
    // Cancel previous pending validation
    if (pendingResolve) {
      pendingResolve(undefined);
    }
    pendingResolve = resolve;
    debouncedCheckDuplicate(
      value,
      props.customer?.uuid,
      props.project_uuid,
      resolve,
    );
  });

/** The project name's pattern, then (in the organisation) its uniqueness. */
export const validateProjectName = (
  value,
  props: { customer?: { uuid?: string }; project_uuid?: string },
  config: ProjectCreateConfig,
) => {
  const error = checkPattern(value, config);
  if (error) {
    return error;
  }
  if (!props.customer?.uuid) {
    return undefined;
  }
  return checkDuplicate(value, props);
};
