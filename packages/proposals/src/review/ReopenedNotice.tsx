import { FC } from 'react';
import { formatDateTime, translate } from 'waldur-i18n-runtime';
import { StepContributionReopening } from 'waldur-js-client';
import { AlertItem } from 'waldur-ui';

/**
 * That a submitted review or contribution was reopened for changes: who asked
 * for what, and until when; once submitted again, only that it was revised.
 * Nothing where it never was, or where the reopening ended without a revision.
 */
export const ReopenedNotice: FC<{
  reopening?: StepContributionReopening | null;
  /** Shown to whoever has to revise the work, rather than to its readers. */
  own?: boolean;
  className?: string;
}> = ({ reopening, own, className }) => {
  if (!reopening) return null;
  if (!reopening.is_being_revised) {
    return reopening.resubmitted_at ? (
      <p
        className="mb-0 text-quaternary text-xs"
        data-testid="revised-after-reopening"
      >
        {translate('Revised and submitted again {date}', {
          date: formatDateTime(reopening.resubmitted_at),
        })}
      </p>
    ) : null;
  }
  return (
    <AlertItem
      variant="warning"
      className={className}
      title={own ? translate('Changes requested') : translate('Being revised')}
      body={
        <>
          <p className="mb-1 whitespace-pre-line">{reopening.message}</p>
          <p className="mb-0">
            {[
              reopening.reopened_by_name
                ? translate('Reopened {date} by {name}.', {
                    date: formatDateTime(reopening.reopened_at),
                    name: reopening.reopened_by_name,
                  })
                : translate('Reopened {date}.', {
                    date: formatDateTime(reopening.reopened_at),
                  }),
              reopening.due_at
                ? translate('Due {date}.', {
                    date: formatDateTime(reopening.due_at),
                  })
                : null,
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
        </>
      }
      data-testid="being-revised"
    />
  );
};
