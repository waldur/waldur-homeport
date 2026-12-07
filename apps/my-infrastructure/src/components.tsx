import { translate } from 'waldur-i18n-runtime';
import { Project } from 'waldur-js-client';
import { PageHeader, PageHeaderProps } from 'waldur-layout';

import { SectionKey, sectionHref } from './router';

/**
 * A page's title row, with breadcrumbs in the top bar: Projects, the
 * project, then the page when it is not the overview. A page inside a
 * section (one VM) names the section as `parent`.
 */
export const ProjectPageHeader = ({
  project,
  parent,
  ...props
}: {
  project: Project;
  title: string;
  parent?: { section: SectionKey; text: string };
} & Omit<PageHeaderProps, 'context' | 'breadcrumbs' | 'title'>) => {
  const isOverview = props.title === project.name;
  return (
    <PageHeader
      {...props}
      breadcrumbs={[
        { key: 'projects', text: translate('Projects') },
        isOverview
          ? { key: 'project', text: project.name, active: true }
          : {
              key: 'project',
              text: project.name,
              to: sectionHref(project.uuid, 'overview'),
            },
        ...(parent
          ? [
              {
                key: 'parent',
                text: parent.text,
                to: sectionHref(project.uuid, parent.section),
              },
            ]
          : []),
        ...(isOverview
          ? []
          : [{ key: 'section', text: props.title, active: true }]),
      ]}
    />
  );
};

/** Under this month's cost: whether it is an estimate, and the month ahead. */
export const costFooter = (
  cost: { fromEstimate: boolean; expected?: number },
  formatMoney: (amount?: number) => string | undefined,
) =>
  [
    cost.fromEstimate ? translate('Estimate') : null,
    cost.expected !== undefined
      ? translate('about {amount} by month end', {
          amount: formatMoney(cost.expected),
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ') || undefined;
