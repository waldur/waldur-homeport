import { translate } from 'waldur-i18n-runtime';
import { CoiTypeEnum } from 'waldur-js-client';

/**
 * The types of conflict of interest, as a call configures their handling and
 * an evaluator reports one: grouped from the conflicts that call for recusal,
 * through those to manage, to those only disclosed.
 */
export const getCoiTypeOptions = (): Array<{
  value: CoiTypeEnum;
  label: string;
}> => [
  // Real conflicts (must recuse)
  { value: 'INST_SAME', label: translate('Same institution') },
  { value: 'FIN_DIRECT', label: translate('Direct financial interest') },
  { value: 'REL_FAMILY', label: translate('Family relationship') },
  { value: 'ROLE_NAMED', label: translate('Named on proposal') },
  { value: 'COLLAB_ACTIVE', label: translate('Active collaboration') },
  { value: 'REL_MENTOR', label: translate('Mentor/mentee relationship') },
  { value: 'REL_SUPERVISOR', label: translate('Supervisor relationship') },
  // Apparent conflicts (requires management)
  { value: 'COAUTH_RECENT', label: translate('Recent co-authorship') },
  { value: 'INST_DEPT', label: translate('Same department') },
  { value: 'INST_FORMER', label: translate('Former institution') },
  { value: 'ROLE_CONF', label: translate('Conference organizer') },
  { value: 'COLLAB_GRANT', label: translate('Grant collaboration') },
  { value: 'REL_EDITORIAL', label: translate('Editorial relationship') },
  { value: 'COMPET', label: translate('Competitor') },
  // Potential conflicts (disclosure only)
  { value: 'COAUTH_OLD', label: translate('Distant co-authorship') },
  { value: 'INST_CONSORT', label: translate('Consortium membership') },
  { value: 'CONF_ATTEND', label: translate('Conference participation') },
  { value: 'SOC_MEMBER', label: translate('Professional society') },
];
