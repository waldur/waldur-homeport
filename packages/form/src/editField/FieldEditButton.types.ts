import { FC } from 'react';
import { FieldRenderProps } from 'react-final-form';
import { ModalSize, PropertyItemProps } from 'waldur-ui';

export interface FieldEditButtonProps extends Partial<
  Omit<PropertyItemProps, 'actions'>
> {
  title?: string;
  scope: any;
  name: string;
  callback(formData): Promise<any>;
  fieldComponent: FC<FieldRenderProps<any>>;
  hideLabel?: boolean;
  fieldProps?: Record<string, any>;
  /**
   * Value submitted when the control is cleared. React Final Form parses an
   * emptied text input to `undefined`, and `JSON.stringify` then drops the key
   * from the PATCH body entirely — so without this the field silently keeps its
   * old value. Defaults to `''`; numeric controls use `null`.
   */
  emptyValue?: any;
  tooltip?: string;
  iconNode?: React.ReactNode;
  /** Shown above the control in the edit dialog. */
  dialogDescription?: React.ReactNode;
  /** The edit dialog's size; the modal's default when left out. */
  dialogSize?: ModalSize;
  /**
   * The dialog writes out why the value is refused, for a control that only
   * marks itself invalid. One that explains its own errors leaves it off.
   */
  showFieldError?: boolean;
}
