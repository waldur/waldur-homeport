import { useQuery } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import { useField } from 'react-final-form';
import { feedbackCollectorsAudiencePreview, User } from 'waldur-js-client';

import { FormLabel, useDebouncedValue } from 'waldur-ui';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { StateIndicator } from '@/core/StateIndicator';
import { AsyncSelect } from '@/form/select';
import { translate } from '@/i18n';
import { userAutocomplete } from '@/marketplace/common/autocompletes';
import { SimpleTable } from '@/table/SimpleTable';

import { getKindLabels } from './AudienceRulesField';
import { InvalidIcon } from './InvalidIcon';
import { RuleRow, toAudienceRules } from './rules';

interface CheckRow {
  key: string;
  rule: number;
  condition: string;
  matched: boolean;
  reason: string;
}

const getPreview = (rules, user?: string) =>
  feedbackCollectorsAudiencePreview({
    body: { audience_rules: rules, user },
  }).then(({ data }) => data);

// The server names what is wrong with the rules, such as a pattern that is
// not a regex; only its messages are shown, not the field paths around them.
const getMessages = (value): string[] =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(getMessages)
      : [];

const formatUser = (user: User) =>
  user.email ? `${user.full_name} (${user.email})` : user.full_name;

const MatchBadge = ({ matched }: { matched: boolean }) => (
  <StateIndicator
    variant={matched ? 'success' : 'neutral'}
    label={matched ? translate('Matches') : translate('No match')}
    tone="outline"
    shape="pill"
  />
);

/**
 * How many users the rules match, and whether and why one given user is in
 * the audience. Follows the rules as they are edited.
 */
export const AudiencePreview: FC<{ name?: string }> = ({
  name = 'audience_rules',
}) => {
  const rows = useField<RuleRow[]>(name, { subscription: { value: true } })
    .input.value;
  const rules = useDebouncedValue(
    useMemo(() => toAudienceRules(rows || []), [rows]),
    400,
  );
  const [user, setUser] = useState<User>();

  const size = useQuery({
    queryKey: ['FeedbackAudienceSize', rules],
    queryFn: () => getPreview(rules).then((data) => data.count),
    retry: false,
  });
  const check = useQuery({
    queryKey: ['FeedbackAudienceCheck', rules, user?.uuid],
    queryFn: () => getPreview(rules, user.uuid).then((data) => data.check),
    enabled: Boolean(user),
    retry: false,
  });

  const labels = getKindLabels();
  const checkRows: CheckRow[] = (check.data?.rules ?? []).flatMap(
    (rule, ruleIndex) =>
      rule.conditions.map((condition) => ({
        key: `${ruleIndex}-${condition.condition}`,
        rule: ruleIndex + 1,
        condition: labels[condition.condition] ?? condition.condition,
        matched: condition.matched,
        reason: condition.reason,
      })),
  );
  const userName = user?.full_name;

  return (
    <div className="flex flex-col gap-3">
      <p
        className={`m-0 flex items-start gap-1.5 text-sm leading-5 ${size.isError ? 'text-danger' : 'text-tertiary'}`}
        aria-live="polite"
      >
        {size.isError ? (
          <>
            <InvalidIcon />
            {translate('Cannot count matching users: {error}', {
              error:
                getMessages(getErrorBody(size.error)).join(' ') ||
                translate('the server refused these rules.'),
            })}
          </>
        ) : size.data === undefined ? (
          translate('Counting matching users…')
        ) : (
          translate('{count} users match these rules.', {
            count: size.data,
          })
        )}
      </p>
      <div className="flex flex-col gap-1.5">
        <FormLabel htmlFor="audience-check-user">
          {translate('Check a user')}
        </FormLabel>
        <AsyncSelect
          inputId="audience-check-user"
          placeholder={translate('Select a user...')}
          loadOptions={userAutocomplete}
          defaultOptions
          value={user ?? null}
          onChange={(choice: User) => setUser(choice ?? undefined)}
          getOptionValue={(option: User) => option.uuid}
          getOptionLabel={formatUser}
          isClearable
        />
      </div>
      {check.data ? (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-sm text-primary">
            {check.data.matched
              ? translate('{user} is in the audience.', { user: userName })
              : translate('{user} is not in the audience.', {
                  user: userName,
                })}
          </p>
          {checkRows.length ? (
            <SimpleTable<CheckRow>
              rowKey="key"
              rows={checkRows}
              columns={[
                {
                  title: translate('Rule'),
                  render: ({ row }) => row.rule,
                },
                {
                  title: translate('Condition'),
                  render: ({ row }) => row.condition,
                },
                {
                  title: translate('Result'),
                  render: ({ row }) => <MatchBadge matched={row.matched} />,
                },
                {
                  title: translate('Why'),
                  render: ({ row }) => row.reason,
                },
              ]}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
