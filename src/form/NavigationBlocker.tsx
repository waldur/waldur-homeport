import { useRouter } from '@uirouter/react';
import { useCallback } from 'react';

import { UnsavedChangesGuard, UnsavedChangesGuardProps } from 'waldur-form';

/** Has the portal's router ask before the state `exiting` is left. */
export const useBlockLeaving = (
  exiting: string,
): UnsavedChangesGuardProps['block'] => {
  const router = useRouter();
  return useCallback(
    (leave) => {
      const deregister = router.transitionService.onBefore({ exiting }, leave);
      return () => {
        deregister();
      };
    },
    [router, exiting],
  );
};

interface NavigationBlockerProps extends Omit<
  UnsavedChangesGuardProps,
  'block'
> {
  /** The route state whose exit is guarded. */
  exiting: string;
}

/** Asks before leaving a form with unsaved changes. Render inside the form. */
export const NavigationBlocker = ({
  exiting,
  ...props
}: NavigationBlockerProps) => (
  <UnsavedChangesGuard block={useBlockLeaving(exiting)} {...props} />
);
