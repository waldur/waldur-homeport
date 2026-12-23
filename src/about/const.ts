import type { AgreementTypeEnum } from 'waldur-js-client';

export const USER_AGREEMENT_TYPES = {
  privacy_policy: 'PP',
  terms_of_service: 'TOS',
} satisfies Record<string, AgreementTypeEnum>;
