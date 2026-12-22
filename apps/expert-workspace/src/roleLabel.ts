import { translate } from 'waldur-i18n-runtime';

/** A role key that already names the lead, such as `lead_rapporteur`. */
const LEAD_KEY = /(^|_)lead(_|$)/;

/** A role name that already says "lead", such as "Lead rapporteur". */
const LEAD_NAME = /\blead\b/i;

/**
 * The user's part through an evaluator role: "Rapporteur (lead)" for the
 * lead's, the role's name alone otherwise. A role that already names the
 * lead ("Lead rapporteur") is not marked twice. That is read from the role's
 * key, which the call gives in no language, where there is one (a role
 * assignment); a task carries only the name, so its name is read instead.
 */
export const describeRole = ({
  role_name,
  is_lead,
  role_key,
}: {
  role_name: string;
  is_lead?: boolean | null;
  role_key?: string | null;
}) => {
  const namesLead = role_key
    ? LEAD_KEY.test(role_key)
    : LEAD_NAME.test(role_name);
  return is_lead && !namesLead
    ? translate('{role} (lead)', { role: role_name })
    : role_name;
};
