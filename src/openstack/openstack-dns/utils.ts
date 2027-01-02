import { OpenStackDnsRecordSet, OpenStackDnsZone } from 'waldur-js-client';

import { translate } from '@/i18n';
import { ActionContext } from '@/resource/actions/types';

/** One record per line, as the records field of a recordset dialog shows them. */
export const recordsToText = (records: string[] = []) => records.join('\n');

/** The records typed into a recordset dialog, one per line, blanks dropped. */
export const textToRecords = (text: string = '') =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

export const validateRecordsText = (value: string) =>
  textToRecords(value).length
    ? undefined
    : translate('Enter at least one record.');

/** Only the tenant that owns a zone may change, share or delete it. */
export const validateZoneOwned = (
  ctx: ActionContext<OpenStackDnsZone>,
): string =>
  ctx.resource.is_owned
    ? undefined
    : translate(
        'The zone is shared with this tenant by another project: only its owner can change it.',
      );

export const validateRecordSetEditable = (
  ctx: ActionContext<OpenStackDnsRecordSet>,
): string => {
  if (ctx.resource.is_managed) {
    return translate(
      'Designate keeps this record itself: it cannot be changed.',
    );
  }
  if (!ctx.resource.is_editable) {
    return translate(
      'The zone is shared with this tenant: only records the tenant created can be changed.',
    );
  }
};

/** What deleting a zone takes with it: Designate deletes its records too. */
export const getZoneDeletionNote = (zone: OpenStackDnsZone) => {
  const count = zone.recordset_count ?? 0;
  return count === 1
    ? translate('Its 1 record is deleted with it.')
    : translate('All {count} of its records are deleted with it.', { count });
};

export const validateZoneHasShares = (
  ctx: ActionContext<OpenStackDnsZone>,
): string =>
  ctx.resource.shares?.length
    ? undefined
    : translate('The zone is not shared with any tenant.');
