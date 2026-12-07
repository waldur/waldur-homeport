import { formatDate } from '@/core/dateUtils';
import { SafeMarkdown } from '@/core/SafeMarkdown';
import { translate } from '@/i18n';

interface ReleaseChangelogProps {
  changelog?: string | null;
  /** Shown as a heading above the changelog when given. */
  version?: string;
  releasedAt?: string | null;
}

/** A release's markdown changelog, optionally headed by its version. */
export const ReleaseChangelog = ({
  changelog,
  version,
  releasedAt,
}: ReleaseChangelogProps) => (
  <div data-testid="release-changelog">
    {version || releasedAt ? (
      <div className="flex items-baseline gap-2 mb-1">
        {version ? (
          <h4 className="text-base font-semibold mb-0">{version}</h4>
        ) : null}
        {releasedAt ? (
          <span className="text-sm text-tertiary">
            {translate('Released {date}', { date: formatDate(releasedAt) })}
          </span>
        ) : null}
      </div>
    ) : null}
    {changelog?.trim() ? (
      <SafeMarkdown text={changelog} smallTitles />
    ) : (
      <p className="text-sm text-quaternary mb-0">
        {translate('No changelog was provided.')}
      </p>
    )}
  </div>
);
