import { translate } from 'waldur-i18n-runtime';

// As the portal's profile page labels them (UserProfileTabs.tsx), for the
// user to find them there.
const getLabels = (): Record<string, string> => ({
  username: translate('Username'),
  email: translate('Email'),
  first_name: translate('First name'),
  last_name: translate('Last name'),
  full_name: translate('Full name'),
  native_name: translate('Native name'),
  phone_number: translate('Phone number'),
  organization: translate('Organization name'),
  job_title: translate('Job position'),
  affiliations: translate('Affiliations'),
  gender: translate('Gender'),
  personal_title: translate('Personal title'),
  birth_date: translate('Birth date'),
  place_of_birth: translate('Place of birth'),
  address: translate('Address'),
  country_of_residence: translate('Country of residence'),
  nationality: translate('Nationality'),
  nationalities: translate('Nationalities'),
  organization_country: translate('Organization country'),
  organization_type: translate('Organization type'),
  organization_registry_code: translate('Organization registry code'),
  organization_vat_code: translate('Organization VAT code'),
  organization_address: translate('Organization address'),
  eduperson_assurance: translate('Assurance levels'),
  civil_number: translate('ID code'),
  identity_source: translate('Identity source'),
  active_isds: translate('Active ISDs'),
  uid_number: translate('POSIX UID'),
  primary_gid: translate('POSIX primary GID'),
});

/** A profile field's name, or its key for one this list does not know. */
export const profileFieldLabel = (field: string): string =>
  getLabels()[field] ?? field;
