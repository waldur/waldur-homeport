import { type GenderEnum } from 'waldur-js-client';

import { getGenderChoices, getOrganizationTypeOptions } from 'waldur-form';

import { translate } from '@/i18n';

// Helper functions
export const parseGender = (value: unknown): GenderEnum | undefined => {
  if (value === null || value === undefined || typeof value !== 'string')
    return undefined;
  const v = value.trim();
  const match = getGenderChoices().find((c) => c.value === v);
  return match?.value;
};

export const formatGender = (value: unknown): string | undefined => {
  const parsed = parseGender(value);
  if (!parsed) return undefined;

  const choices = getGenderChoices();
  return choices.find((c) => c.value === parsed)?.label;
};

export const formatOrganizationType = (
  urn: string | null | undefined,
): string => {
  if (!urn) return '';
  const options = getOrganizationTypeOptions();
  return options.find((o) => o.value === urn)?.label || urn;
};

// Known assurance URI to human-friendly label mapping
const ASSURANCE_LABELS: Record<string, string> = {
  'https://refeds.org/assurance/IAP/low': 'IAP Low',
  'https://refeds.org/assurance/IAP/medium': 'IAP Medium',
  'https://refeds.org/assurance/IAP/high': 'IAP High',
  'https://refeds.org/assurance/IAP/local-enterprise': 'IAP Local Enterprise',
  'https://refeds.org/assurance/ID/unique': 'ID Unique',
  'https://refeds.org/assurance/ID/eppn-unique-no-reassign': 'EPPN Unique',
  'https://refeds.org/assurance/ID/eppn-unique-reassign-1y':
    'EPPN Unique (1yr)',
  'https://refeds.org/assurance/ATP/ePA-1m': 'ATP Monthly',
  'https://refeds.org/assurance/ATP/ePA-1d': 'ATP Daily',
  'https://refeds.org/assurance/profile/cappuccino': 'Cappuccino',
  'https://refeds.org/assurance/profile/espresso': 'Espresso',
};

// Helper to format REFEDS assurance URIs with human-friendly labels
export const formatAssuranceUri = (uri: string): string => {
  if (!uri) return '';

  // Check if we have a known label for this URI
  if (ASSURANCE_LABELS[uri]) {
    return ASSURANCE_LABELS[uri];
  }

  // Try to extract the meaningful part from REFEDS URIs
  // e.g., "https://refeds.org/assurance/IAP/low" -> "IAP/low"
  try {
    const url = new URL(uri);
    const path = url.pathname.replace('/assurance/', '').replace(/^\//, '');
    return path || uri;
  } catch {
    // If not a valid URL, just return as-is
    return uri;
  }
};

/** The eight standard eduPerson affiliation values. Offered as suggestions
 * only: identity providers commonly send *scoped* values
 * (`faculty@university.example`) via voPersonExternalAffiliation, so anything
 * outside this list has to stay typeable. */
export const getAffiliationOptions = () => [
  { value: 'faculty', label: translate('Faculty') },
  { value: 'staff', label: translate('Staff') },
  { value: 'student', label: translate('Student') },
  { value: 'employee', label: translate('Employee') },
  { value: 'alum', label: translate('Alumni') },
  { value: 'member', label: translate('Member') },
  { value: 'affiliate', label: translate('Affiliate') },
  { value: 'library-walk-in', label: translate('Library walk-in') },
];

/** Known REFEDS assurance URIs, labelled. A deployment may require a URI no
 * profile lists, so these are suggestions rather than a closed set. */
export const getAssuranceLevelOptions = () =>
  Object.entries(ASSURANCE_LABELS).map(([value, label]) => ({ value, label }));
