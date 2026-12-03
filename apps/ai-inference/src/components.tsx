import { ReactNode, useCallback } from 'react';
import { formatDayMonth, translate } from 'waldur-i18n-runtime';
import {
  Project,
  ResourceApiKeyStatus,
  SpendingLimitUsage,
} from 'waldur-js-client';
import {
  abbreviation,
  PageHeader,
  PageHeaderProps,
  UsageInline,
  UsageMeter,
} from 'waldur-layout';
import { useFormatMoney } from 'waldur-shell';
import {
  Avatar,
  Badge,
  BadgeVariant,
  Card,
  CardContent,
  CardFooter,
  PropertyItem,
} from 'waldur-ui';

import { periodLabel } from './format';
import { sectionHref } from './router';

/**
 * A page's title row, with breadcrumbs in the top bar: the project, then
 * the page. The organisation is the top bar's switcher, not a crumb.
 */
export const ProjectPageHeader = ({
  project,
  ...props
}: { project: Project } & Omit<PageHeaderProps, 'context' | 'breadcrumbs'>) => {
  const isOverview = props.title === project.name;
  return (
    <PageHeader
      {...props}
      breadcrumbs={[
        isOverview
          ? { key: 'project', text: project.name, active: true }
          : {
              key: 'project',
              text: project.name,
              to: sectionHref(project.uuid, 'overview'),
            },
        ...(isOverview
          ? []
          : [{ key: 'page', text: String(props.title), active: true }]),
      ]}
    />
  );
};

/**
 * One spending limit as the portal draws a meter (propVal.meter): "€18.40 /
 * €50.00" over a bar that turns amber past 75% and red past 90%.
 */
const LimitMeter = ({
  status,
  caption,
}: {
  status: SpendingLimitUsage;
  /** Under the bar, muted: when the limit starts again. */
  caption?: string;
}) => {
  const formatMoney = useFormatMoney();
  return (
    <UsageMeter
      used={status.used}
      limit={status.limit}
      format={formatMoney}
      label={periodLabel(status.period)}
      caption={caption}
    />
  );
};

/**
 * The limit closest to being reached, on one line, as the portal's inline
 * meter (propVal.meter, display "inline"): a short bar, then "€18.40 /
 * €50.00".
 */
export const LimitInline = ({ status }: { status: SpendingLimitUsage }) => {
  const formatMoney = useFormatMoney();
  return (
    <UsageInline
      used={status.used}
      limit={status.limit}
      format={formatMoney}
      label={periodLabel(status.period)}
    />
  );
};

/** Every limit of a key, in words, for the hint beside its closest one. */
export const useLimitsText = () => {
  const formatMoney = useFormatMoney();
  return useCallback(
    (statuses: SpendingLimitUsage[]) =>
      statuses
        .map(
          (status) =>
            `${periodLabel(status.period)}: ${formatMoney(status.used) ?? status.used} / ${formatMoney(status.limit) ?? status.limit}`,
        )
        .join(' · '),
    [formatMoney],
  );
};

/**
 * Spending limits as rows: the period, then its meter; `prefix` names whose
 * limit it is ("Your key · This month").
 */
export const LimitRows = ({
  statuses,
  prefix,
  withReset,
}: {
  statuses: SpendingLimitUsage[];
  prefix?: string;
  /** Say when each limit starts again, under its meter. */
  withReset?: boolean;
}) => (
  <>
    {statuses.map((status) => (
      <PropertyItem
        key={`${status.component_type}-${status.period}`}
        label={
          prefix
            ? `${prefix} · ${periodLabel(status.period)}`
            : periodLabel(status.period)
        }
        value={
          <LimitMeter
            status={status}
            caption={
              withReset && status.resets_at
                ? translate('Resets {when}', {
                    when: formatDayMonth(status.resets_at),
                  })
                : undefined
            }
          />
        }
      />
    ))}
  </>
);

const STATE_BADGES: Record<
  ResourceApiKeyStatus['state'],
  { variant: BadgeVariant; label: () => string }
> = {
  OK: { variant: 'success', label: () => translate('Active') },
  Paused: { variant: 'warning', label: () => translate('Paused') },
  Creating: { variant: 'info', label: () => translate('Being created') },
  Updating: { variant: 'info', label: () => translate('Changing') },
  Deleting: { variant: 'info', label: () => translate('Being deleted') },
  Deleted: { variant: 'neutral', label: () => translate('Deleted') },
  Erred: { variant: 'danger', label: () => translate('Failed') },
};

export const KeyStateBadge = ({
  keyStatus,
}: {
  keyStatus: ResourceApiKeyStatus;
}) => {
  const badge = STATE_BADGES[keyStatus.state] ?? STATE_BADGES.OK;
  return (
    <Badge variant={badge.variant} shape="pill">
      {badge.label()}
    </Badge>
  );
};

/** Under the state: why a key is paused and when it resumes, or what failed. */
export const keyStateNote = (key: ResourceApiKeyStatus): string | undefined => {
  if (key.state === 'Paused' && key.paused_by_limit) {
    return key.limit_resumes_at
      ? translate('Limit reached · resumes {when}', {
          when: formatDayMonth(key.limit_resumes_at),
        })
      : translate('Limit reached · resumes when the limit is raised');
  }
  if (key.state === 'Creating') {
    return translate('The service is creating it.');
  }
  if (key.state === 'Erred') {
    return key.error_message?.trim() || undefined;
  }
  return undefined;
};

/**
 * A service or an offering as the marketplace's offering card draws it
 * (DetailedCard): its logo, name and provider, what it is about, badges,
 * then its buttons in the footer.
 */
export const OfferingCard = ({
  name,
  provider,
  thumbnail,
  badges,
  footer,
  selected,
  children,
}: {
  name: string;
  provider: string;
  thumbnail?: string | null;
  /** State and facts, in the marketplace card's badge row. */
  badges?: ReactNode;
  footer?: ReactNode;
  selected?: boolean;
  children?: ReactNode;
}) => (
  <Card bordered selected={selected} className="h-full overflow-hidden">
    <CardContent className="p-4 flex flex-1 flex-col">
      <div className="flex items-center gap-3 mb-3">
        <Avatar
          src={thumbnail ?? undefined}
          initials={abbreviation(name)}
          tone="subtle"
          size={48}
          isContain
          aria-hidden="true"
        />
        <div className="overflow-hidden">
          <div className="text-base font-medium line-clamp-2">{name}</div>
          <div className="text-quaternary text-sm truncate">{provider}</div>
        </div>
      </div>
      <div className="flex grow flex-col gap-3">{children}</div>
      {badges ? (
        <div className="flex flex-wrap gap-1.5 mt-3">{badges}</div>
      ) : null}
    </CardContent>
    {footer ? (
      <CardFooter className="py-3 px-4 flex justify-end gap-1.5">
        {footer}
      </CardFooter>
    ) : null}
  </Card>
);
