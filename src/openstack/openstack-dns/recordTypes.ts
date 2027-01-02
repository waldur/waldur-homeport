import { RecordTypeEnum } from 'waldur-js-client';

/** Record types a tenant may create. Designate keeps SOA, and the apex NS. */
const CREATABLE_RECORD_TYPES: RecordTypeEnum[] = [
  'A',
  'AAAA',
  'CNAME',
  'MX',
  'TXT',
  'SRV',
  'CAA',
  'NS',
  'PTR',
  'SPF',
  'SSHFP',
  'NAPTR',
  'CERT',
  'HTTPS',
  'SVCB',
  'TLSA',
];

export const getRecordTypeOptions = () =>
  CREATABLE_RECORD_TYPES.map((value) => ({ value, label: value }));
