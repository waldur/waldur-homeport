import { get, set } from 'es-toolkit/compat';
import { FORM_ERROR } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { useMemo } from 'react';
import { Field, Form } from 'react-final-form';
import { getErrorBody } from 'waldur-auth-core';
import { translate } from 'waldur-i18n-runtime';
import { CloseDialogButton, FormText, ModalDialog, useModal } from 'waldur-ui';

import { FieldError } from '../FieldError';
import { SubmitButton } from '../SubmitButton';

import { FieldEditButtonProps } from './FieldEditButton.types';

/**
 * What a refused save said about the edited field itself -- a value the
 * server rejects for a reason the dialog cannot check up front -- so the
 * dialog can show it under the field, not only in the notification.
 */
const refusedFieldError = (error: any, name: string) => {
  // A callback that knows better what to say about its field -- one that
  // saves a larger object than the field, say -- rejects with `fieldError`.
  if (error?.fieldError) return error.fieldError;
  if ((error?.status ?? error?.response?.status) !== 400) return undefined;
  const body = getErrorBody(error);
  if (!body) return undefined;
  const message = get(body, name) ?? body[name];
  return message ?? undefined;
};

// A callback may reject with `fieldHint` too: lines on what to do about the
// refusal, shown as help under its errors rather than as more errors. They are
// kept among the submission errors, so they clear with them.
const REFUSAL_HINTS = 'refusalHints';

export const EditFieldDialog = (props: { resolve: FieldEditButtonProps }) => {
  const { closeDialog } = useModal();

  const initialValues = useMemo(
    () => ({
      value: get(props.resolve.scope, props.resolve.name),
    }),
    [props.resolve],
  );

  // An emptied text input arrives as `undefined` (React Final Form's default
  // parse), and `JSON.stringify` then drops the key from the PATCH body — so
  // clearing a field used to be a silent no-op. Substitute an explicit empty
  // value instead. `??` is deliberately avoided: a field may declare `null` as
  // its empty value, and that must survive.
  const resolveValue = (value: any) => {
    if (value !== undefined) {
      return value;
    }
    return props.resolve.emptyValue === undefined
      ? ''
      : props.resolve.emptyValue;
  };

  return (
    <Form
      mutators={{ ...arrayMutators }}
      initialValues={initialValues}
      onSubmit={(formData) =>
        props.resolve
          .callback(set({}, props.resolve.name, resolveValue(formData.value)))
          .then(() => {
            closeDialog();
          })
          // The callback (a mutation) surfaces its own error notification and
          // rejects on failure; keep the dialog open and swallow the rejection
          // so it doesn't bubble up as an unhandled promise rejection. What
          // the server said about this field is shown under it as well.
          .catch((error) => {
            const message = refusedFieldError(error, props.resolve.name);
            return message
              ? { [FORM_ERROR]: message, [REFUSAL_HINTS]: error?.fieldHint }
              : undefined;
          })
      }
      render={({
        handleSubmit,
        submitting,
        hasValidationErrors,
        errors,
        dirty,
        submitError,
        submitErrors,
        dirtySinceLastSubmit,
      }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={props.resolve.title}
            subtitle={props.resolve.description}
            headerLess={!props.resolve.title}
            footer={
              <>
                <CloseDialogButton className="flex-1" />
                <SubmitButton
                  // A refused save leaves a submission error, not an invalid
                  // value: the user may change the value and try again.
                  disabled={hasValidationErrors || !dirty}
                  submitting={submitting}
                  label={translate('Confirm')}
                  variant="primary"
                  className="flex-1"
                />
              </>
            }
          >
            {props.resolve.dialogDescription && (
              <div className="mb-3">{props.resolve.dialogDescription}</div>
            )}
            <Field
              render={props.resolve.fieldComponent}
              name="value"
              label={props.resolve.hideLabel ? undefined : props.resolve.label}
              tooltip={props.resolve.warnTooltip}
              required={props.resolve.required}
              {...props.resolve.fieldProps}
            />
            {/* Why the changed value is refused, where the control does not
                say it itself. */}
            {props.resolve.showFieldError && dirty && errors?.value && (
              <FieldError error={errors.value} />
            )}
            {submitError && !dirtySinceLastSubmit && (
              <>
                <FieldError error={submitError} />
                {submitErrors?.[REFUSAL_HINTS]?.map((hint: string) => (
                  <FormText key={hint} as="div">
                    {hint}
                  </FormText>
                ))}
              </>
            )}
          </ModalDialog>
        </form>
      )}
    />
  );
};
