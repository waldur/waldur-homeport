import { pick } from 'es-toolkit';
import { Form } from 'react-final-form';
import { getErrorBody } from 'waldur-auth-core';
import {
  type EditableProfileField,
  getProfileField,
  profileFieldLabel,
  required,
  requiredArray,
  SubmitButton,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
// waldur-js-client is deliberately absent from this package's package.json —
// see the comment on the same import in
// packages/api-client/src/requestHelpers.ts.
import { type PatchedUserRequest, usersPartialUpdate } from 'waldur-js-client';
import { buttonVariants } from 'waldur-ui';

import { GateCard } from './GateCard';
import { sortMissingFields } from './missingProfileFields';
import { createPortalLinks } from './portalLinks';
import { useCurrentUser, useReloadCurrentUser } from './useCurrentUser';
import { useManagedMutation } from './useManagedMutation';

/** Spaces alone are no answer: the backend trims them. */
const filledIn = (value: unknown) =>
  Array.isArray(value)
    ? requiredArray(value)
    : required(typeof value === 'string' ? value.trim() : value);

const listFields = (names: string[]) => names.map(profileFieldLabel).join(', ');

const MissingFieldsForm = ({ names }: { names: EditableProfileField[] }) => {
  const user = useCurrentUser();
  const reloadUser = useReloadCurrentUser();
  const { mutateAsync } = useManagedMutation({
    mutationFn: (body: PatchedUserRequest) =>
      usersPartialUpdate({ path: { uuid: user.uuid }, body }),
    // The answer opens the app's pages, or leaves what is still missing.
    refetch: reloadUser,
    errorMessage: translate('Unable to save your profile.'),
  });
  return (
    <Form
      onSubmit={async (values) => {
        try {
          await mutateAsync(pick(values, names));
        } catch (error) {
          // What the server said about a field is shown under it.
          return pick(getErrorBody(error) ?? {}, names);
        }
      }}
      render={({ handleSubmit, submitting }) => (
        <form onSubmit={handleSubmit} className="w-full" noValidate>
          {names.map((name) => {
            const { FormField, label, hint, inputProps } = getProfileField(
              name,
              true,
            );
            return (
              <FormField
                key={name}
                name={name}
                label={label}
                description={hint}
                required
                validate={filledIn}
                {...inputProps}
              />
            );
          })}
          <SubmitButton submitting={submitting} label={translate('Save')} />
        </form>
      )}
    />
  );
};

export const ProfileStep = ({
  appName,
  missingFields,
  protectedMethods,
}: {
  appName: string;
  missingFields: string[];
  protectedMethods?: string[];
}) => {
  const user = useCurrentUser();
  const { editable, locked, email, readOnly } = sortMissingFields(
    user,
    missingFields,
    protectedMethods,
  );
  return (
    <GateCard title={translate('Complete your profile to continue')}>
      {editable.length > 0 && <MissingFieldsForm names={editable} />}
      {email && (
        <>
          <p className="m-0 text-sm text-tertiary">
            {translate(
              'Your email address is missing. You set it on your profile page.',
            )}
          </p>
          {/* The sign-in page, not the profile page: with a session and an
              incomplete profile it opens the profile page, and that one comes
              back here once nothing is missing (docs/micro-apps.md). */}
          <a
            href={createPortalLinks(appName).login()}
            className={buttonVariants({
              variant: editable.length ? 'secondary' : 'primary',
              size: 'md',
            })}
          >
            {translate('Go to profile')}
          </a>
        </>
      )}
      {locked.length > 0 && (
        <p className="m-0 text-sm text-tertiary">
          {user.identityProviderLabel
            ? translate(
                'Your identity provider, {provider}, did not send: {fields}. Ask them to add this, then sign in again.',
                {
                  provider: user.identityProviderLabel,
                  fields: listFields(locked),
                },
              )
            : translate(
                'Your identity provider did not send: {fields}. Ask them to add this, then sign in again.',
                { fields: listFields(locked) },
              )}
        </p>
      )}
      {readOnly.length > 0 && (
        <p className="m-0 text-sm text-tertiary">
          {translate(
            'You cannot fill in these required fields yourself: {fields}. Contact support to have them added.',
            { fields: listFields(readOnly) },
          )}
        </p>
      )}
    </GateCard>
  );
};
