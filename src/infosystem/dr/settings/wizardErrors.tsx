import { FORM_ERROR } from 'final-form';
import { FC, ReactNode, useEffect } from 'react';
import { useForm } from 'react-final-form';

import { AlertItem } from 'waldur-ui';
import { WizardModal, WizardStepProps } from 'waldur-wizard';

import { getErrorBody } from '@/core/ErrorMessageFormatter';

/**
 * The API's refusal as form errors: a field's first message on the field,
 * whatever names no field above the review.
 */
export const toSubmitErrors = (
  error: unknown,
  fields: readonly string[],
): Record<string, string> => {
  const body = (getErrorBody(error) || {}) as Record<string, unknown>;
  const first = (value: unknown) =>
    Array.isArray(value) ? String(value[0]) : value ? String(value) : '';
  const errors: Record<string, string> = {};
  const rest: string[] = [];
  for (const [key, value] of Object.entries(body)) {
    if (fields.includes(key)) {
      errors[key] = first(value);
    } else if (value) {
      rest.push(first(value));
    }
  }
  if (rest.length) errors[FORM_ERROR] = rest.join(' ');
  return errors;
};

/**
 * On the review step of a wizard: sends the user to the first step with a
 * refused field, where the field says why, and says what names no field.
 */
export const RefusalJump: FC<{
  props: WizardStepProps;
  /** The step each field is on. */
  fieldSteps: Record<string, number>;
}> = ({ props, fieldSteps }) => {
  const errors = props.submitErrors as Record<string, string> | undefined;
  const target = errors
    ? Math.min(
        ...Object.keys(errors)
          .map((key) => fieldSteps[key])
          .filter((step) => step !== undefined),
      )
    : Infinity;
  useEffect(() => {
    if (Number.isFinite(target) && target !== props.step) {
      props.onStep?.(target);
    }
  }, [target]);
  const general = errors?.[FORM_ERROR];
  return general ? (
    <AlertItem
      variant="error"
      className="mb-4"
      data-testid="wizard-refusal"
      title={general}
    />
  ) : null;
};

/**
 * Marks the refused fields of the step touched as it opens, so they say
 * why: they were not on screen when the form was submitted.
 */
const TouchRefused: FC = () => {
  const form = useForm();
  useEffect(() => {
    const errors = form.getState().submitErrors || {};
    const fields = form.getRegisteredFields();
    for (const name of Object.keys(errors)) {
      if (fields.includes(name)) form.blur(name);
    }
  }, [form]);
  return null;
};

/** A step of these wizards: the modal, with the refusals on its fields. */
export const StepModal: FC<WizardStepProps & { children: ReactNode }> = ({
  children,
  ...props
}) => (
  <WizardModal {...props}>
    {children}
    {/* After the fields, so they are registered when it runs. */}
    <TouchRefused />
  </WizardModal>
);
