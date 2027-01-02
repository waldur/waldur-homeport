import { FC, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Badge, CountryFlag } from 'waldur-ui';

import { clearToBlank } from '../clearToBlank';
import { CountrySelectField } from '../CountrySelectField';
import { DateField } from '../DateField';
import {
  CountryEditField,
  DateEditField,
  MultiCountrySelectEditField,
  PhoneNumberEditField,
  SelectEditField,
  StringEditField,
} from '../editField/editFields';
import { MultiCountrySelectField } from '../MultiCountrySelectField';
import { PhoneNumberField } from '../PhoneNumberField';
import { SelectField } from '../select/SelectField';
import { StringField } from '../StringField';
import { withFormGroup } from '../withFormGroup';

import { profileFieldLabel } from './profileFieldLabels';
import {
  getGenderChoices,
  getOrganizationTypeOptions,
  getPersonalTitleOptions,
} from './profileFieldOptions';

/** How a field is entered and shown, whoever draws it. */
interface FieldDefinition {
  /** A row showing the value, edited in a dialog. */
  EditField: FC<any>;
  /** The input with its label, as a field of a form. */
  FormField: FC<any>;
  description?: string;
  /** How to write the value, for a form that has no room for descriptions. */
  hint?: string;
  /** What the input itself takes, such as its options. */
  inputProps?: Record<string, unknown>;
  renderValue?(value: any): ReactNode;
}

const TEXT = {
  EditField: StringEditField,
  FormField: withFormGroup(StringField),
};
const PHONE = {
  EditField: PhoneNumberEditField,
  FormField: withFormGroup(PhoneNumberField),
};
const SELECT = {
  EditField: SelectEditField,
  FormField: withFormGroup(SelectField),
};
const DATE = { EditField: DateEditField, FormField: withFormGroup(DateField) };
const COUNTRY = {
  EditField: CountryEditField,
  FormField: withFormGroup(CountrySelectField),
};
const COUNTRIES = {
  EditField: MultiCountrySelectEditField,
  FormField: withFormGroup(MultiCountrySelectField),
};

const renderCountry = (code: string) =>
  code ? (
    <>
      <CountryFlag countryCode={code} fontSize={14} /> {code}
    </>
  ) : null;

const renderCountries = (codes: unknown) =>
  Array.isArray(codes) && codes.length > 0 ? (
    <span className="flex flex-wrap gap-1.5">
      {(codes as string[]).map((code) => (
        <Badge key={code} variant="neutral" tone="outline">
          <CountryFlag countryCode={code} fontSize={14} /> {code}
        </Badge>
      ))}
    </span>
  ) : null;

const getPhoneNumberHint = () =>
  translate('International format with country code, e.g. +1 202 555 1234');

const getDefinitions = (isSelf = true) =>
  ({
    first_name: {
      ...TEXT,
      description: isSelf
        ? translate('Display your first name on your profile')
        : translate("Display the user's first name on their profile"),
    },
    last_name: {
      ...TEXT,
      description: isSelf
        ? translate('Display your last name on your profile')
        : translate("Display the user's last name on their profile"),
    },
    native_name: TEXT,
    phone_number: {
      ...PHONE,
      description: getPhoneNumberHint(),
      hint: getPhoneNumberHint(),
    },
    personal_title: {
      ...SELECT,
      description: isSelf
        ? translate('Your honorific title (Mr, Ms, Dr, Prof, etc.)')
        : translate("The user's honorific title"),
      inputProps: {
        options: getPersonalTitleOptions(),
        simpleValue: true,
        parse: clearToBlank,
      },
    },
    gender: {
      ...SELECT,
      description: isSelf
        ? translate('Your gender')
        : translate("The user's gender"),
      inputProps: {
        options: getGenderChoices(),
        simpleValue: true,
        parse: clearToBlank,
      },
    },
    birth_date: {
      ...DATE,
      description: isSelf
        ? translate('Your date of birth')
        : translate("The user's date of birth"),
      inputProps: { captionLayout: 'dropdown', maxDate: 'today' },
    },
    place_of_birth: {
      ...TEXT,
      description: isSelf
        ? translate('Your place of birth')
        : translate("The user's place of birth"),
    },
    country_of_residence: {
      ...COUNTRY,
      description: isSelf
        ? translate('Your current country of residence')
        : translate("The user's current country of residence"),
      inputProps: { parse: clearToBlank },
      renderValue: renderCountry,
    },
    nationality: {
      ...COUNTRY,
      description: isSelf
        ? translate('Your primary nationality')
        : translate("The user's primary nationality"),
      inputProps: { parse: clearToBlank },
      renderValue: renderCountry,
    },
    nationalities: {
      ...COUNTRIES,
      description: isSelf
        ? translate('All your citizenships')
        : translate("All the user's citizenships"),
      renderValue: renderCountries,
    },
    organization: {
      ...TEXT,
      description: isSelf
        ? translate(
            'Specify the name of the organization you are affiliated with',
          )
        : translate(
            'Specify the name of the organization the user is affiliated with',
          ),
    },
    organization_country: {
      ...COUNTRY,
      description: isSelf
        ? translate("Your organization's country")
        : translate("The user's organization country"),
      inputProps: { parse: clearToBlank },
      renderValue: renderCountry,
    },
    organization_type: {
      ...SELECT,
      description: isSelf
        ? translate('The type of organization you belong to')
        : translate('The type of organization the user belongs to'),
      inputProps: {
        options: getOrganizationTypeOptions(),
        simpleValue: true,
        parse: clearToBlank,
      },
    },
    organization_registry_code: {
      ...TEXT,
      description: isSelf
        ? translate("Your organization's registry code")
        : translate("The user's organization registry code"),
    },
    organization_vat_code: {
      ...TEXT,
      description: isSelf
        ? translate("Your organization's VAT code")
        : translate("The user's organization VAT code"),
    },
    organization_address: {
      ...TEXT,
      description: isSelf
        ? translate("Your organization's postal address")
        : translate("The user's organization address"),
    },
    job_title: {
      ...TEXT,
      description: isSelf
        ? translate('Describe your role or position within the organization')
        : translate(
            "Describe the user's role or position within the organization",
          ),
    },
  }) satisfies Record<string, FieldDefinition>;

/** A profile field that users fill in themselves. Email is not one: it is
 * changed through a link sent to the new address. */
export type EditableProfileField = keyof ReturnType<typeof getDefinitions>;

export interface ProfileFieldDefinition extends FieldDefinition {
  label: string;
}

/**
 * The one definition of an editable profile field, for the portal's profile
 * page and the micro-apps alike. `isSelf` words the description for the user's
 * own profile rather than for someone else's.
 */
export const getProfileField = (
  name: EditableProfileField,
  isSelf: boolean,
): ProfileFieldDefinition => ({
  ...getDefinitions(isSelf)[name],
  label: profileFieldLabel(name),
});

/** Whether users fill the field in themselves, when nothing locks it. */
export const isEditableProfileField = (
  name: string,
): name is EditableProfileField => name in getDefinitions();

/** Whether the field's value comes from the user's identity provider, so that
 * it cannot be changed here. `protectedMethods` is the deployment's
 * PROTECT_USER_DETAILS_FOR_REGISTRATION_METHODS. */
export const isProfileFieldLocked = (
  user: { identity_provider_fields?: string[]; registration_method?: string },
  name: string,
  protectedMethods: string[] = [],
): boolean =>
  (user.identity_provider_fields ?? []).includes(name) ||
  protectedMethods.includes(user.registration_method ?? '');
