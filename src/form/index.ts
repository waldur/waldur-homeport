import { ComponentProps } from 'react';

import { lazyOnce } from '@/core/lazyOnce';

import { CountrySelectField } from './CountrySelectField';
import { EmailField } from './EmailField';
import { ImageField } from './ImageField';
import type MarkdownEditor from './MarkdownEditor';
import type { MonacoField } from './MonacoField';
import { CreatableSelectField } from './select/CreatableSelectField';
import { SelectField } from './select/SelectField';
import { SliderNumberField } from './SliderNumberField';
import { StringField } from './StringField';
import { TextField } from './TextField';
import { TimezoneField } from './TimezoneField';
import { withFormGroup } from './withFormGroup';

export {
  AsyncSelectGroup,
  BooleanGroup,
  CommaSeparatedListGroup,
  DateGroup,
  DateTimeGroup,
  FieldError,
  FileUploadGroup,
  NumberGroup,
  RadioGroup,
  SecretGroup,
  SubmitButton,
  YearGroup,
} from 'waldur-form';

export { FormGroup } from './FormGroup';
export { NumberField } from './NumberField';
export { BaseStringField, StringField } from './StringField';
export { FileUploadField } from './FileUploadField';
export { FormFooter } from './FormFooter';
export { SelectField } from './select/SelectField';
export { TextField } from './TextField';
export { BaseSecretField } from './SecretField';

// Built here, not taken from waldur-form: this StringField can show a
// character count.
export const StringGroup = withFormGroup(StringField);
export const SelectGroup = withFormGroup(SelectField);
export const TextGroup = withFormGroup(TextField);
export const CreatableSelectGroup = withFormGroup(CreatableSelectField);
export const SliderNumberGroup = withFormGroup(SliderNumberField);
export const CountrySelectGroup = withFormGroup(CountrySelectField);

// Monaco and the markdown editor are the two heaviest dependencies in the
// app; loaded on first use so this barrel stays cheap for everything else.
// lazyOnce, not lazyComponent: once the chunk is in, later fields must mount
// synchronously (NotificationForm renders one Monaco field per tab).
const LazyMarkdownEditor = lazyOnce<ComponentProps<typeof MarkdownEditor>>(
  () => import('./MarkdownEditor'),
);
const LazyMonacoField = lazyOnce<ComponentProps<typeof MonacoField>>(() =>
  import('./MonacoField').then((module) => ({ default: module.MonacoField })),
);
export const MarkdownGroup = withFormGroup(LazyMarkdownEditor);
export const MonacoGroup = withFormGroup(LazyMonacoField);
export const TimezoneGroup = withFormGroup(TimezoneField);
export const EmailGroup = withFormGroup(EmailField);
export const ImageGroup = withFormGroup(ImageField);
