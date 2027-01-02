import { withEditField } from 'waldur-form';

import MarkdownEditor from './MarkdownEditor';

// The edit fields live in waldur-form, where the micro-apps use them too.
// The one below wraps an input that only the portal has.
export {
  AsyncSelectEditField,
  BooleanEditField,
  CommaSeparatedListEditField,
  CountryEditField,
  DateEditField,
  EmailEditField,
  MultiCountrySelectEditField,
  NumberEditField,
  SecretEditField,
  SelectEditField,
  StringEditField,
  TextEditField,
  withEditField,
} from 'waldur-form';
export { EditFieldProvider } from './EditFieldContext';

export const MarkdownEditField = withEditField(MarkdownEditor);
