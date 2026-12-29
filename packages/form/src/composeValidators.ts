// Validators receive (value, allValues, meta) from react-final-form; forward all
// three so composed validators can cross-check other fields in the form.
export const composeValidators =
  (...validators) =>
  (value, allValues?, meta?) =>
    validators.reduce(
      (error, validator) => error || validator(value, allValues, meta),
      undefined,
    );
