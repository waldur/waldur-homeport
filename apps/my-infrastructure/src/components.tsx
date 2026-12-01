import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Project } from 'waldur-js-client';
import {
  BreadcrumbTrail,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from 'waldur-ui';

import { navigate, SectionKey, sectionHref } from './router';

/**
 * A page's title row: the project, then the section when it is not the
 * overview. A page inside a section (one VM) names the section as `parent`.
 */
export const PageHeader = ({
  project,
  title,
  description,
  actions,
  parent,
  badge,
  icon,
}: {
  project: Project;
  title: string;
  description: ReactNode;
  actions?: ReactNode;
  parent?: { section: SectionKey; text: string };
  /** Next to the title: the object's state. */
  badge?: ReactNode;
  /** Before the title, for an object's page. */
  icon?: ReactNode;
}) => {
  const isOverview = title === project.name;
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <BreadcrumbTrail
          items={[
            { key: 'projects', text: translate('Projects') },
            isOverview
              ? { key: 'project', text: project.name, active: true }
              : {
                  key: 'project',
                  text: project.name,
                  onClick: () =>
                    navigate(sectionHref(project.uuid, 'overview')),
                },
            ...(parent
              ? [
                  {
                    key: 'parent',
                    text: parent.text,
                    onClick: () =>
                      navigate(sectionHref(project.uuid, parent.section)),
                  },
                ]
              : []),
            ...(isOverview
              ? []
              : [{ key: 'section', text: title, active: true }]),
          ]}
        />
        <div className="flex items-start gap-4">
          {icon ? (
            <span className="mt-1 flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-subtle text-brand">
              {icon}
            </span>
          ) : null}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold">{title}</h1>
              {badge}
            </div>
            <div className="mt-1 text-sm text-quaternary">{description}</div>
          </div>
        </div>
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:flex-nowrap">
          {actions}
        </div>
      ) : null}
    </div>
  );
};

/** A titled card: a section of an object's page. */
export const SectionCard = ({
  title,
  actions,
  children,
  className,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <Card className={className}>
    <CardHeader className="flex-nowrap gap-3">
      <CardTitle>{title}</CardTitle>
      {actions}
    </CardHeader>
    <CardContent>{children}</CardContent>
  </Card>
);

/** Under this month's cost: whether it is an estimate, and the month ahead. */
export const costFooter = (
  cost: { fromEstimate: boolean; expected?: number },
  formatMoney: (amount?: number) => string | undefined,
) =>
  [
    cost.fromEstimate ? translate('Estimate') : null,
    cost.expected !== undefined
      ? translate('about {amount} for the whole month', {
          amount: formatMoney(cost.expected),
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ') || undefined;
