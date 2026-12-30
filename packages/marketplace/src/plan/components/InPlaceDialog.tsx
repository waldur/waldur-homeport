import { FC, ReactNode, RefObject } from 'react';
import { ModalShell } from 'waldur-ui';

interface InPlaceDialogProps {
  open: boolean;
  onHide(): void;
  /** The button that opened it, which gets the focus back. */
  buttonRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/**
 * A dialog over the one its button may sit in. The app has one openDialog
 * slot, so opening it there would replace a form being filled in, and lose
 * what was typed.
 */
export const InPlaceDialog: FC<InPlaceDialogProps> = ({
  open,
  onHide,
  buttonRef,
  children,
}) => (
  <ModalShell
    open={open}
    onHide={onHide}
    layer="confirm"
    size="lg"
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      buttonRef.current?.focus();
    }}
  >
    {children}
  </ModalShell>
);
