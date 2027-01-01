import { FingerprintIcon } from '@phosphor-icons/react';
import classNames from 'classnames';
import { FunctionComponent, useState } from 'react';

import { BaseButton, Card, CardContent } from 'waldur-ui';

import { returnToMicroApp } from '@/auth/authNavigation';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { PAGE_CONTAINER_BOUNDED_CLASSNAME } from '@/navigation/pageContainer';
import { router } from '@/router';
import { useNotify } from '@/store/notify';
import {
  clearBlockedNavigation,
  getBlockedNavigation,
} from '@/user/blockedNavigation';
import { needsPasskeyEnrollment } from '@/user/passkeys/enforcement';
import { UsersService } from '@/user/UsersService';
import { useUser } from '@/workspace/hooks';

const DEFAULT_STATE = 'profile.details';

const PasskeyRegisterDialog = lazyComponent(() =>
  import('./PasskeyRegisterDialog').then((module) => ({
    default: module.PasskeyRegisterDialog,
  })),
);

type Notify = Pick<
  ReturnType<typeof useNotify>,
  'showError' | 'showErrorResponse'
>;

/**
 * Runs after a successful enrolment. Refreshes the signed-in user so the
 * transition guard sees has_passkey, then resumes the page the guard
 * remembered when it sent the user here — the same handoff the
 * profile-manage gate does once the terms are accepted.
 *
 * Exported for tests; the dialog calls it fire-and-forget, so it must never
 * reject.
 */
export const resumeAfterEnrolment = async ({
  showError,
  showErrorResponse,
}: Notify): Promise<void> => {
  let user;
  try {
    user = await UsersService.refreshCurrentUser();
  } catch (e) {
    showErrorResponse(
      e,
      translate(
        'The passkey was registered, but your account could not be refreshed. Reload the page to continue.',
      ),
    );
    return;
  }
  // Navigating now would only bounce straight back here with a success
  // toast and no explanation, and a second click would enrol another key.
  if (needsPasskeyEnrollment(user)) {
    showError(
      translate(
        'The passkey was registered, but your account still reports none. Reload the page to continue.',
      ),
    );
    return;
  }
  // The sign-in came from a micro-app: it goes back there, a page of its own.
  if (returnToMicroApp()) {
    clearBlockedNavigation();
    return;
  }
  const blocked = getBlockedNavigation();
  const target =
    blocked && router.stateRegistry.get(blocked.toState)
      ? blocked
      : { toState: DEFAULT_STATE, toParams: {} };
  // The remembered page is left in storage: the onSuccess hook in
  // transitions.ts clears it on arrival, so a superseded or aborted attempt
  // keeps the intent for the next gate. A rejected go() means another
  // transition (the user's own click, or a guard redirect) already took
  // over — there is nothing further to do or report.
  await router.stateService
    .go(target.toState, target.toParams)
    .catch(() => undefined);
};

/**
 * Shown instead of the requested page when a privileged account has not yet
 * enrolled a passkey.
 *
 * The page offers exactly one action. Anything else here would be a way
 * around the requirement, and the transition hook sends the user straight
 * back anyway.
 */
export const PasskeyEnrollmentRequired: FunctionComponent = () => {
  const user = useUser();
  const { openDialog } = useModal();
  const notify = useNotify();
  // The dialog closes before the resume finishes; keep the button busy until
  // then so a slow refresh can't be answered with a second enrolment.
  const [resuming, setResuming] = useState(false);

  const enrol = () =>
    openDialog(PasskeyRegisterDialog, {
      resolve: {
        refetch: async () => {
          setResuming(true);
          try {
            await resumeAfterEnrolment(notify);
          } finally {
            setResuming(false);
          }
        },
      },
    });

  return (
    <div className={classNames(PAGE_CONTAINER_BOUNDED_CLASSNAME, 'py-8')}>
      <div className="flex flex-wrap justify-center">
        <div className="w-full md:w-7/12 lg:w-6/12">
          <Card>
            <CardContent className="text-center p-8">
              <div className="mb-4 flex justify-center">
                <FingerprintIcon
                  size={51}
                  weight="bold"
                  className="text-brand"
                />
              </div>
              <h2 className="mb-3">{translate('Add a passkey to continue')}</h2>
              <p className="text-quaternary mb-6">
                {translate(
                  'This deployment requires a passkey for administrator accounts. Add one now to carry on — it takes a moment, and you can use your device screen lock or a security key.',
                )}
              </p>
              <BaseButton
                pending={resuming}
                onClick={enrol}
                label={translate('Add passkey')}
                className="w-full"
                data-testid="passkey-enrollment-required-add"
                variant="primary"
                size="lg"
              />
              {user?.username && (
                <p className="text-quaternary mt-5 mb-0">
                  {translate('Signed in as {username}', {
                    username: user.username,
                  })}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
