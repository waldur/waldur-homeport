import { FC } from 'react';

import { AlertItem } from 'waldur-ui';

import { translate } from '@/i18n';

import { ProjectUsageReport } from './ProjectUsageReport';

const MAX_LISTED = 10;

const describeReport = ({ apiItem }: ProjectUsageReport) =>
  `${apiItem.project_identifier}, ${apiItem.resource}, ${apiItem.year}-${String(apiItem.month).padStart(2, '0')}`;

export const UnreadableReportsNotice: FC<{ reports: ProjectUsageReport[] }> = ({
  reports,
}) => {
  if (reports.length === 0) return null;
  const listed = reports.slice(0, MAX_LISTED).map(describeReport).join('; ');
  return (
    <AlertItem
      type="floating"
      variant="warning"
      className="mb-2.5"
      title={translate(
        'Some usage reports could not be read. This page leaves them out of the usage it shows.',
      )}
      body={
        reports.length > MAX_LISTED
          ? translate('{reports}; and {count} more', {
              reports: listed,
              count: reports.length - MAX_LISTED,
            })
          : listed
      }
    />
  );
};
