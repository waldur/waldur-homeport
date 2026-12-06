import { resolveSecretPolicy } from './secretOptions';

/** A secret the provider sets: the customer has nothing to give for it. */
export const isProvidedSecret = (option) =>
  option?.type === 'secret' &&
  !resolveSecretPolicy(option.default_configs).customerSets;

/**
 * Whether the order form needs a value for `option` before it can be
 * submitted. An unchecked switch is an answer, and a secret the provider sets
 * is not the customer's to give, so neither is, required or not (as on the
 * server).
 */
export const isRequiredOptionInput = (option) =>
  Boolean(option?.required) &&
  option.type !== 'boolean' &&
  !isProvidedSecret(option);
