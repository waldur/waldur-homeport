import { translate } from 'waldur-i18n-runtime';
// waldur-js-client is deliberately absent from this package's package.json:
// see packages/api-client/src/requestHelpers.ts.
import { type GenderEnum } from 'waldur-js-client';

/** Matches backend `User.gender` - use functions to defer translation  */
export const getGenderChoices = (): Array<{
  value: GenderEnum;
  label: string;
}> => [
  { value: 'male', label: translate('Male') },
  { value: 'female', label: translate('Female') },
  { value: 'unknown', label: translate('Unknown') },
];

// Personal title options
export const getPersonalTitleOptions = () => [
  { value: 'Mr', label: translate('Mr') },
  { value: 'Ms', label: translate('Ms') },
  { value: 'Mrs', label: translate('Mrs') },
  { value: 'Miss', label: translate('Miss') },
  { value: 'Dr', label: translate('Dr') },
  { value: 'Prof', label: translate('Prof') },
  { value: 'Sir', label: translate('Sir') },
  { value: 'Dame', label: translate('Dame') },
];

// SCHAC organization types
export const getOrganizationTypeOptions = () => [
  {
    value: 'urn:schac:homeOrganizationType:int:university',
    label: translate('University'),
  },
  {
    value: 'urn:schac:homeOrganizationType:int:research-institution',
    label: translate('Research Institution'),
  },
  {
    value: 'urn:schac:homeOrganizationType:int:company',
    label: translate('Company'),
  },
  {
    value: 'urn:schac:homeOrganizationType:int:government',
    label: translate('Government'),
  },
  {
    value: 'urn:schac:homeOrganizationType:int:nren',
    label: translate('NREN'),
  },
  {
    value: 'urn:schac:homeOrganizationType:int:other',
    label: translate('Other'),
  },
];
