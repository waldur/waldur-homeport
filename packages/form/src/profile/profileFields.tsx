import { FC, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Badge, CountryFlag } from 'waldur-ui';

import { clearToBlank } from '../clearToBlank';
import {
  CountryEditField,
  DateEditField,
  MultiCountrySelectEditField,
  PhoneNumberEditField,
  SelectEditField,
  StringEditField,
} from '../editField/editFields';

import { profileFieldLabel } from './profileFieldLabels';
import {
  getGenderChoices,
  getOrganizationTypeOptions,
  getPersonalTitleOptions,
} from './profileFieldOptions';

/** How a field is entered and shown, whoever draws it. */
interface FieldDefinition {
  EditField: FC<any>;
  description?: string;
  /** What the input itself takes, such as its options. */
  inputProps?: Record<string, unknown>;
  renderValue?(value: any): ReactNode;
}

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

const getDefinitions = (isSelf: boolean) =>
  ({
    first_name: {
      EditField: StringEditField,
      description: isSelf
        ? translate('Display your first name on your profile')
        : translate("Display the user's first name on their profile"),
    },
    last_name: {
      EditField: StringEditField,
      description: isSelf
        ? translate('Display your last name on your profile')
        : translate("Display the user's last name on their profile"),
    },
    native_name: { EditField: StringEditField },
    phone_number: {
      EditField: PhoneNumberEditField,
      description: translate(
        'International format with country code, e.g. +1 202 555 1234',
      ),
    },
    personal_title: {
      EditField: SelectEditField,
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
      EditField: SelectEditField,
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
      EditField: DateEditField,
      description: isSelf
        ? translate('Your date of birth')
        : translate("The user's date of birth"),
      inputProps: { captionLayout: 'dropdown', maxDate: 'today' },
    },
    place_of_birth: {
      EditField: StringEditField,
      description: isSelf
        ? translate('Your place of birth')
        : translate("The user's place of birth"),
    },
    country_of_residence: {
      EditField: CountryEditField,
      description: isSelf
        ? translate('Your current country of residence')
        : translate("The user's current country of residence"),
      inputProps: { parse: clearToBlank },
      renderValue: renderCountry,
    },
    nationality: {
      EditField: CountryEditField,
      description: isSelf
        ? translate('Your primary nationality')
        : translate("The user's primary nationality"),
      inputProps: { parse: clearToBlank },
      renderValue: renderCountry,
    },
    nationalities: {
      EditField: MultiCountrySelectEditField,
      description: isSelf
        ? translate('All your citizenships')
        : translate("All the user's citizenships"),
      renderValue: renderCountries,
    },
    organization: {
      EditField: StringEditField,
      description: isSelf
        ? translate(
            'Specify the name of the organization you are affiliated with',
          )
        : translate(
            'Specify the name of the organization the user is affiliated with',
          ),
    },
    organization_country: {
      EditField: CountryEditField,
      description: isSelf
        ? translate("Your organization's country")
        : translate("The user's organization country"),
      inputProps: { parse: clearToBlank },
      renderValue: renderCountry,
    },
    organization_type: {
      EditField: SelectEditField,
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
      EditField: StringEditField,
      description: isSelf
        ? translate("Your organization's registry code")
        : translate("The user's organization registry code"),
    },
    organization_vat_code: {
      EditField: StringEditField,
      description: isSelf
        ? translate("Your organization's VAT code")
        : translate("The user's organization VAT code"),
    },
    organization_address: {
      EditField: StringEditField,
      description: isSelf
        ? translate("Your organization's postal address")
        : translate("The user's organization address"),
    },
    job_title: {
      EditField: StringEditField,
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
