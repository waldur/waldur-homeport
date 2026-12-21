import {
  ArticleIcon,
  ChalkboardTeacherIcon,
  GraduationCapIcon,
  HandshakeIcon,
  Icon,
  IdentificationBadgeIcon,
  ScalesIcon,
  UserCircleIcon,
  UserFocusIcon,
  UserSquareIcon,
} from '@phosphor-icons/react';

/** The roles the call templates come with, by what their holder does. */
const TEMPLATE_ROLE_ICONS: Record<string, Icon> = {
  rapporteur: ArticleIcon,
  consensus_expert: HandshakeIcon,
  review_panel_chair: ChalkboardTeacherIcon,
  domain_panel_chair: ChalkboardTeacherIcon,
  sub_panel_chair: ChalkboardTeacherIcon,
  panel_referee: ScalesIcon,
  panel_assessor: ScalesIcon,
};

/** For the roles a call names itself, in the order the call lists them. */
const OTHER_ROLE_ICONS: Icon[] = [
  IdentificationBadgeIcon,
  UserFocusIcon,
  GraduationCapIcon,
  UserSquareIcon,
  UserCircleIcon,
  ...new Set(Object.values(TEMPLATE_ROLE_ICONS)),
];

/** An icon for each of a call's evaluator roles, no two alike while they last. */
export const evaluatorRoleIcons = (
  roles: Array<{ uuid: string; key?: string }>,
): Record<string, Icon> => {
  const icons: Record<string, Icon> = {};
  const used = new Set<Icon>();
  const take = (uuid: string, icon: Icon) => {
    icons[uuid] = icon;
    used.add(icon);
  };
  for (const { uuid, key } of roles) {
    const icon = TEMPLATE_ROLE_ICONS[key ?? ''];
    if (icon && !used.has(icon)) take(uuid, icon);
  }
  for (const { uuid } of roles) {
    if (icons[uuid]) continue;
    take(
      uuid,
      OTHER_ROLE_ICONS.find((icon) => !used.has(icon)) ?? OTHER_ROLE_ICONS[0],
    );
  }
  return icons;
};
