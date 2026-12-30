import { createLoadOptions } from 'waldur-api-client';
import { usersList } from 'waldur-js-client';

/** Searches the users the viewer may see, for an async select. */
export const usersAutocomplete = createLoadOptions(usersList, 'query', {
  field: [
    'full_name',
    'url',
    'email',
    'uuid',
    'username',
    'registration_method',
    'is_active',
  ],
  o: ['full_name'],
});
