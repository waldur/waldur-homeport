import { ProposalScienceField } from 'waldur-js-client';

/** The backend's science_fields.MAX_FIELDS. */
export const MAX_SCIENCE_FIELDS = 20;

/** A row of the form: a sub-domain uuid and a share, either not yet given. */
export interface ScienceFieldRow {
  sub_domain: string | null;
  share: number | '';
}

const shareOf = (row: { share: number | '' }) => Number(row.share) || 0;

/**
 * A row the API is sent: one with a sub-domain and a share. A row added but
 * not finished is the applicant's input in progress, not a field: it is not
 * saved, and neither the total nor the primary field counts it, so the form
 * shows the verdict the backend will give.
 */
export const isCompleteScienceField = (row?: Partial<ScienceFieldRow> | null) =>
  Boolean(row?.sub_domain) && shareOf(row as ScienceFieldRow) >= 1;

export const scienceFieldsTotal = (rows: ScienceFieldRow[] = []) =>
  rows
    .filter(isCompleteScienceField)
    .reduce((sum, row) => sum + shareOf(row), 0);

/**
 * The primary field, as the backend picks it: the largest share, the first
 * listed on a tie, of the complete rows. -1 when there is none.
 */
export const primaryScienceFieldIndex = (
  rows: ScienceFieldRow[] = [],
): number =>
  rows.reduce(
    (best, row, index) =>
      isCompleteScienceField(row) &&
      (best === -1 || shareOf(row) > shareOf(rows[best]))
        ? index
        : best,
    -1,
  );

/** A typed share as the whole percentage the API takes. */
export const parseShare = (value: unknown): number | '' => {
  if (value === '' || value === null || value === undefined) return '';
  const share = Math.trunc(Number(value));
  return Number.isNaN(share) ? '' : share;
};

/** The form rows of a proposal's stored fields. */
export const toScienceFieldRows = (
  fields?: ProposalScienceField[] | null,
): ScienceFieldRow[] =>
  (fields ?? []).map((field) => ({
    sub_domain: field.sub_domain,
    share: field.share,
  }));

/** What the API is sent: the complete rows, in order. */
export const toScienceFieldsBody = (rows?: ScienceFieldRow[] | null) =>
  (rows ?? [])
    .filter(isCompleteScienceField)
    .map((row) => ({ sub_domain: row.sub_domain, share: shareOf(row) }));

/** "Physics › Astrophysics 60%; …", the primary field first-listed as given. */
export const formatScienceFields = (
  fields?: ProposalScienceField[] | null,
): string =>
  (fields ?? [])
    .map(
      (field) =>
        `${field.domain_name} › ${field.sub_domain_name} ${field.share}%`,
    )
    .join('; ');
