import { useRouter } from '@uirouter/react';
import { useCallback } from 'react';

import { UnsavedChangesGuard, UnsavedChangesGuardProps } from 'waldur-form';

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
}: NavigationBlockerProps) => {
  const router = useRouter();
  const block = useCallback(
    (leave: () => Promise<boolean>) => {
      const deregister = router.transitionService.onBefore({ exiting }, leave);
      return () => {
        deregister();
      };
    },
    [router, exiting],
  );
  return <UnsavedChangesGuard block={block} {...props} />;
};
