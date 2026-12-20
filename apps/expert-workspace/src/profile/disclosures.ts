import { DateTime } from 'luxon';
import { fixURL } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import { CoiDisclosureForm, CoiDisclosureFormRequest } from 'waldur-js-client';

/**
 * The scope of a general disclosure, filed for no call. A call that requires
 * a disclosure before review (`COI_DISCLOSURE_REQUIRED`) counts only a
 * current one filed for that call, never a general one.
 */
export const GENERAL_SCOPE = 'general';

/**
 * What the call picker starts on: the call, when the expert serves exactly
 * one; a general disclosure when they serve none; otherwise nothing, so the
 * expert picks the call.
 */
export const defaultScope = (calls: { value: string }[]) =>
  calls.length === 1
    ? calls[0].value
    : calls.length === 0
      ? GENERAL_SCOPE
      : undefined;

export interface DisclosureFormValues {
  /** A call's UUID, or GENERAL_SCOPE. */
  scope: string;
  relationship_name?: string;
  relationship_type?: string;
  relationship_organization?: string;
  other_conflicts_description?: string;
  valid_until: string;
  certified: boolean;
}

/** A relationship as the API keeps it in `personal_relationships`. */
export interface DeclaredRelationship {
  name: string;
  relationship_type: string;
  organization?: string;
}

/** A disclosure is valid for a year unless the expert says otherwise. */
export const defaultValidUntil = (now: DateTime = DateTime.now()) =>
  now.plus({ years: 1 }).toISODate();

/** The statement the expert certifies by filing a disclosure. */
export const getCertificationStatement = () =>
  translate(
    'I certify that this disclosure is complete and accurate to the best of my knowledge, and I will file a new one if my circumstances change.',
  );

const trimmed = (value?: string) => (value ?? '').trim();

/**
 * The request body: a general disclosure has no call. A disclosure that
 * declares nothing certifies that the expert has no conflict to declare.
 */
export const disclosureBody = (
  values: DisclosureFormValues,
): CoiDisclosureFormRequest => {
  const name = trimmed(values.relationship_name);
  const other = trimmed(values.other_conflicts_description);
  const relationships: DeclaredRelationship[] = name
    ? [
        {
          name,
          relationship_type: trimmed(values.relationship_type),
          ...(trimmed(values.relationship_organization)
            ? { organization: trimmed(values.relationship_organization) }
            : {}),
        },
      ]
    : [];
  return {
    call:
      values.scope && values.scope !== GENERAL_SCOPE
        ? fixURL(`/proposal-protected-calls/${values.scope}/`)
        : null,
    certified: true,
    certification_statement: getCertificationStatement(),
    has_personal_relationships: relationships.length > 0,
    personal_relationships: relationships as any,
    has_other_conflicts: Boolean(other),
    other_conflicts_description: other,
    valid_until: values.valid_until,
  };
};

/** The relationships a disclosure declares, whatever shape the API holds. */
export const declaredRelationships = (
  disclosure: Pick<CoiDisclosureForm, 'personal_relationships'>,
): DeclaredRelationship[] => {
  const value = disclosure.personal_relationships as unknown;
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is DeclaredRelationship =>
      Boolean(item) && typeof item.name === 'string' && Boolean(item.name),
  );
};

export type DisclosureState = 'current' | 'expired' | 'withdrawn';

/**
 * Whether a disclosure still counts, as the backend's review gate reads it:
 * current while it is not withdrawn (`is_current`) and its `valid_until` has
 * not passed. The backend never clears `is_current` when a disclosure runs
 * out, so the date decides that.
 */
export const disclosureState = (
  disclosure: Pick<CoiDisclosureForm, 'is_current' | 'valid_until'>,
  today: string = DateTime.now().toISODate(),
): DisclosureState => {
  if (!disclosure.is_current) return 'withdrawn';
  return disclosure.valid_until >= today ? 'current' : 'expired';
};

/** One relationship in a line: "Ann Lee, co-author, University of Tartu". */
export const describeRelationship = (relationship: DeclaredRelationship) =>
  [relationship.name, relationship.relationship_type, relationship.organization]
    .filter(Boolean)
    .join(', ');
