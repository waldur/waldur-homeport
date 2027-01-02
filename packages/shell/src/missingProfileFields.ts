import {
  type EditableProfileField,
  isEditableProfileField,
  isProfileFieldLocked,
} from 'waldur-form';

import type { CurrentUser } from './useCurrentUser';

/** The missing fields of a profile, by what the user can do about them. */
export interface MissingProfileFields {
  /** The user fills them in. */
  editable: EditableProfileField[];
  /** They come from the identity provider. */
  locked: string[];
  /** Email is missing: changed in the portal, through a link sent to it. */
  email: boolean;
  /** Somebody else fills them in. */
  readOnly: string[];
}

export const sortMissingFields = (
  user: Pick<CurrentUser, 'identityProviderFields' | 'registrationMethod'>,
  missingFields: string[],
  protectedMethods?: string[],
): MissingProfileFields => {
  const result: MissingProfileFields = {
    editable: [],
    locked: [],
    email: false,
    readOnly: [],
  };
  // The full name is made of these two, and missing only when both are.
  const names = new Set(
    missingFields.flatMap((name) =>
      name === 'full_name' ? ['first_name', 'last_name'] : [name],
    ),
  );
  const provider = {
    identity_provider_fields: user.identityProviderFields,
    registration_method: user.registrationMethod,
  };
  for (const name of names) {
    if (name !== 'email' && !isEditableProfileField(name)) {
      result.readOnly.push(name);
    } else if (isProfileFieldLocked(provider, name, protectedMethods)) {
      result.locked.push(name);
    } else if (isEditableProfileField(name)) {
      result.editable.push(name);
    } else {
      result.email = true;
    }
  }
  return result;
};
