import { withEditField } from 'waldur-form';

import MarkdownEditor from './MarkdownEditor';
import { MultiCountrySelectField } from './MultiCountrySelectField';

// The edit fields live in waldur-form, where the micro-apps use them too.
// The two below wrap inputs that only the portal has.
export {
  AsyncSelectEditField,
  BooleanEditField,
  CommaSeparatedListEditField,
  CountryEditField,
  DateEditField,
  EmailEditField,
  NumberEditField,
  PhoneNumberEditField,
  SecretEditField,
  SelectEditField,
  StringEditField,
  TextEditField,
  withEditField,
} from 'waldur-form';
export { EditFieldProvider } from './EditFieldContext';

export const MultiCountrySelectEditField = withEditField(
  MultiCountrySelectField,
);
export const MarkdownEditField = withEditField(MarkdownEditor);
