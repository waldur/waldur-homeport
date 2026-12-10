import classNames from 'classnames';
import { FC, PropsWithChildren, ReactNode, useRef } from 'react';

import useOnScreen from '@/core/useOnScreen';

import './FloatingButton.scss';

interface FloatingButtonProps {
  /** Shown under the floating copy only: the button in place has its
   * context around it. */
  floatingNote?: ReactNode;
}

export const FloatingButton: FC<PropsWithChildren<FloatingButtonProps>> = (
  props,
) => {
  const mainButtonRef = useRef(null);
  const isOnScreen = useOnScreen(mainButtonRef);

  return (
    <>
      <div ref={mainButtonRef} className="flex justify-between mt-4">
        {props.children}
      </div>
      <div
        className={classNames(
          'floating-button xl:hidden',
          !isOnScreen && 'active',
        )}
      >
        {props.children}
        {props.floatingNote}
      </div>
    </>
  );
};
