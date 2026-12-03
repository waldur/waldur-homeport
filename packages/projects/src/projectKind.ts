import { GlobeSimpleIcon, GraduationCapIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { ProjectKindEnum } from 'waldur-js-client';
import { BadgeVariant } from 'waldur-ui';

/** The kinds of project to offer; `public` only with the experimental UI. */
export const projectKindOptions = (
  experimental: boolean,
): Partial<
  Record<
    ProjectKindEnum,
    { value: ProjectKindEnum; label: string; color: BadgeVariant; icon: any }
  >
> => {
  const baseOptions = {
    default: {
      value: 'default' as ProjectKindEnum,
      label: translate('Regular'),
      color: 'neutral' as BadgeVariant,
      icon: null,
    },
    course: {
      value: 'course' as ProjectKindEnum,
      label: translate('Course'),
      color: 'pink' as BadgeVariant,
      icon: GraduationCapIcon,
    },
  };
  if (experimental) {
    return {
      ...baseOptions,
      public: {
        value: 'public' as ProjectKindEnum,
        label: translate('Public'),
        color: 'blue' as BadgeVariant,
        icon: GlobeSimpleIcon,
      },
    };
  }
  return baseOptions;
};
