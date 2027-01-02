import { CommaSeparatedListField } from '../CommaSeparatedListField';
import { CountrySelectField } from '../CountrySelectField';
import { DateField } from '../DateField';
import { EmailField } from '../EmailField';
import { MultiCountrySelectField } from '../MultiCountrySelectField';
import { NumberField } from '../NumberField';
import { PhoneNumberField } from '../PhoneNumberField';
import { SecretField } from '../SecretField';
import { AsyncSelectField } from '../select/AsyncSelectField';
import { SelectField } from '../select/SelectField';
import { StringField } from '../StringField';
import { SwitchField } from '../SwitchField';
import { TextField } from '../TextField';

import { withEditField } from './withEditField';

// These controls only mark themselves invalid: the dialog says why.
const SHOWS_FIELD_ERROR = { showFieldError: true };

export const StringEditField = withEditField(StringField, SHOWS_FIELD_ERROR);
export const SecretEditField = withEditField(SecretField, SHOWS_FIELD_ERROR);
export const TextEditField = withEditField(TextField, SHOWS_FIELD_ERROR);
export const NumberEditField = withEditField(NumberField, SHOWS_FIELD_ERROR);
export const SelectEditField = withEditField(SelectField, SHOWS_FIELD_ERROR);
export const BooleanEditField = withEditField(SwitchField, {
  ...SHOWS_FIELD_ERROR,
  passLabelToControl: true,
});
export const DateEditField = withEditField(DateField, SHOWS_FIELD_ERROR);
export const CommaSeparatedListEditField = withEditField(
  CommaSeparatedListField,
  SHOWS_FIELD_ERROR,
);
export const AsyncSelectEditField = withEditField(
  AsyncSelectField,
  SHOWS_FIELD_ERROR,
);
export const EmailEditField = withEditField(EmailField, SHOWS_FIELD_ERROR);
export const CountryEditField = withEditField(
  CountrySelectField,
  SHOWS_FIELD_ERROR,
);
export const PhoneNumberEditField = withEditField(
  PhoneNumberField,
  SHOWS_FIELD_ERROR,
);
export const MultiCountrySelectEditField = withEditField(
  MultiCountrySelectField,
);
