import { AsyncSelect } from 'waldur-ui';

import { CommaSeparatedListField } from './CommaSeparatedListField';
import { DateField } from './DateField';
import { DateTimeField } from './DateTimeField';
import { FileUploadField } from './FileUploadField';
import { NumberField } from './NumberField';
import { RadioGroupField } from './RadioGroupField';
import { SecretField } from './SecretField';
import { SelectField } from './select/SelectField';
import { StringField } from './StringField';
import { SwitchField } from './SwitchField';
import { TextField } from './TextField';
import { withFormGroup } from './withFormGroup';
import { YearField } from './YearField';

export * from './FormGroup';
export * from './withFormGroup';
export * from './FieldError';
export * from './FieldWarning';
export * from './FormFieldError';
export * from './InputField';
export * from './StringField';
export * from './TextField';
export * from './SecretField';
export * from './CharacterCount';
export * from './NumberField';
export * from './SwitchField';
export * from './DateField';
export * from './DateTimeField';
export * from './DateTimeRangeField';
export * from './RangeDateField';
export * from './RangeNumberField';
export * from './RadioGroupField';
export * from './SubmitButton';
export * from './FloatingButton';
export * from './FloatingSubmitButton';
export * from './UnsavedChangesGuard';
export * from './FilterBox';
export * from './useDateFieldA11y';
export * from './types';
export * from './required';
export * from './composeValidators';
export * from './clearToBlank';
export * from './select';
export * from './SelectMultiBooleanGroup';
export * from './TimeSelectField';
export * from './CountrySelectField';
export * from './MultiCountrySelectField';
export * from './EmailField';
export * from './formatPhoneNumber';
export * from './PhoneNumberField';
export * from './InternationalPhoneNumberField';
export * from './YearField';
export * from './CommaSeparatedListField';
export * from './FileUploadField';
export * from './AttachmentRow';
export * from './upload/AttachmentCard';
export * from './upload/AttachmentItem';
export * from './upload/AttachmentItemPending';
export * from './upload/AttachmentsList';
export * from './upload/FileDownloader';
export * from './upload/types';
export * from './upload/UploadContainer';
export * from './editField';
export * from './profile';

// Group components combining field adapter with FormGroup and Field
export const StringGroup = withFormGroup(StringField);
export const SelectGroup = withFormGroup(SelectField);
export const TextGroup = withFormGroup(TextField);
export const NumberGroup = withFormGroup(NumberField);
export const BooleanGroup = withFormGroup(SwitchField, {
  passLabelToControl: true,
});
export const RadioGroup = withFormGroup(RadioGroupField, {
  passLabelToControl: true,
});
export const DateGroup = withFormGroup(DateField);
export const DateTimeGroup = withFormGroup(DateTimeField);
export const SecretGroup = withFormGroup(SecretField);
export const AsyncSelectGroup = withFormGroup(AsyncSelect);
export const CommaSeparatedListGroup = withFormGroup(CommaSeparatedListField);
export const FileUploadGroup = withFormGroup(FileUploadField);
export const YearGroup = withFormGroup(YearField);
