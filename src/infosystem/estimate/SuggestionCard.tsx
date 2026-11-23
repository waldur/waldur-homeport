import {
  ArrowsLeftRightIcon,
  CalendarIcon,
  CopyIcon,
  PlusCircleIcon,
  QuestionIcon,
} from '@phosphor-icons/react';
import { FC, ReactNode } from 'react';
import { Suggestion } from 'waldur-js-client';

import {
  Badge,
  Card,
  CardContent,
  cn,
  FeaturedIcon,
  FeaturedIconVariant,
  Switch,
  Tooltip,
} from 'waldur-ui';

import { formatMonth, parseCalendarDate } from '@/core/dateUtils';
import { translate } from '@/i18n';

import { differenceClass, formatMonthlyEffect } from './ResourcePanels';
import { getSuggestionKindLabel, isActionable } from './suggestions';

const KIND_ICONS: Record<
  string,
  { icon: ReactNode; variant: FeaturedIconVariant }
> = {
  redundancy: { icon: <CopyIcon weight="bold" />, variant: 'primary' },
  planned: { icon: <PlusCircleIcon weight="bold" />, variant: 'info' },
  cheaper_plan: {
    icon: <ArrowsLeftRightIcon weight="bold" />,
    variant: 'success',
  },
  price_change: { icon: <CalendarIcon weight="bold" />, variant: 'warning' },
  unpriced: { icon: <QuestionIcon weight="bold" />, variant: 'neutral' },
};

/**
 * "+€203.00 / month", "+€203.00 / month plus usage" when usage is billed on
 * top, and "Billed by usage" when that is all it adds.
 */
const Effect: FC<{ suggestion: Suggestion; concealed: boolean }> = ({
  suggestion,
  concealed,
}) => {
  if (concealed || suggestion.monthly_difference === null) return null;
  const amount = Number(suggestion.monthly_difference);
  const text = formatMonthlyEffect(amount, suggestion.plus_usage);
  // Nothing recurring to price: what it adds is billed as it is used.
  const usageOnly = !amount && suggestion.plus_usage;
  const label = (
    <span
      className={cn(
        'text-end whitespace-nowrap',
        usageOnly
          ? 'text-sm text-tertiary'
          : `font-semibold ${differenceClass(amount)}`,
      )}
      data-testid="suggestion-effect"
    >
      {text}
    </span>
  );
  return suggestion.plus_usage ? (
    <Tooltip
      label={translate(
        'The usage-based part is billed as usage is reported, so it is not in the monthly figure.',
      )}
    >
      {label}
    </Tooltip>
  ) : (
    label
  );
};

interface SuggestionCardProps {
  suggestion: Suggestion;
  applied: boolean;
  onToggle?(on: boolean): void;
  concealed: boolean;
}

/** One suggestion: what was found, what to do, what it costs a month. */
export const SuggestionCard: FC<SuggestionCardProps> = ({
  suggestion,
  applied,
  onToggle,
  concealed,
}) => {
  const kind = KIND_ICONS[suggestion.kind] || KIND_ICONS.unpriced;
  const actionable = isActionable(suggestion);
  return (
    <Card
      data-testid="suggestion-card"
      data-state={applied ? 'checked' : undefined}
      className={applied ? 'border-brand' : undefined}
    >
      <CardContent className="flex gap-4 items-start">
        <FeaturedIcon
          icon={kind.icon}
          variant={kind.variant}
          tone="solid"
          size="md"
        />
        <div className="flex flex-col gap-1 min-w-0 grow">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={actionable ? 'primary' : 'neutral'}>
              {getSuggestionKindLabel(suggestion.kind)}
            </Badge>
            {suggestion.effective_month && (
              <span className="text-sm text-tertiary">
                {translate('From {month}', {
                  month: formatMonth(
                    parseCalendarDate(suggestion.effective_month),
                  ),
                })}
              </span>
            )}
          </div>
          <div className="font-semibold text-primary">{suggestion.title}</div>
          {suggestion.detail && (
            <div className="text-secondary">{suggestion.detail}</div>
          )}
          {suggestion.plan_description && (
            <div className="text-sm text-tertiary">
              {translate('About the plan: {description}', {
                description: suggestion.plan_description,
              })}
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-2 shrink-0">
          <Effect suggestion={suggestion} concealed={concealed} />
          {actionable && onToggle && (
            <Switch
              size="sm"
              checked={applied}
              onCheckedChange={onToggle}
              label={translate('Add to scenario')}
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
};
