import { FieldArray } from 'react-final-form-arrays';
import { translate } from 'waldur-i18n-runtime';

import { InviteRows, InviteRowsProps } from './InviteRows';

const validateRows = (value) => {
  if (!value || value.length === 0) {
    return translate('At least one user is required');
  }

  const validRows = value.filter(
    (row) => row && row.email && row.role_project && row.role_project.role,
  );

  if (validRows.length === 0) {
    return translate('At least one complete user invitation is required');
  }

  return undefined;
};

/** The rows of the form, which needs final-form-arrays' mutators. */
export const InviteRowsGroup = (props: InviteRowsProps) => (
  <FieldArray
    name="rows"
    validate={validateRows}
    render={(arrayProps) => <InviteRows {...arrayProps} {...props} />}
  />
);
