import { FC } from 'react';
import {
  AccountOptionsPreview,
  AccountRename,
  OfferingAccountPreview,
} from 'waldur-js-client';

import { AlertItem, Card, PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

const SETTING_LABELS = {
  account_scope: () => translate('Account scope'),
  username_generation_policy: () => translate('Username generation policy'),
  username_anonymized_prefix: () => translate('Anonymized username prefix'),
  homedir_prefix: () => translate('Home directory prefix'),
  login_shell: () => translate('Login shell'),
};

const getRenameColumns = (): Column<AccountRename>[] => [
  {
    title: translate('Username'),
    render: ({ row }) => <>{renderFieldOrDash(row.username)}</>,
  },
  {
    title: translate('New username'),
    render: ({ row }) => (
      <>
        {row.new_username === null
          ? translate('Allocated with a new UID')
          : renderFieldOrDash(row.new_username)}
      </>
    ),
  },
  {
    title: translate('New home directory'),
    render: ({ row }) => <>{renderFieldOrDash(row.new_home_directory)}</>,
  },
];

const OfferingPreview: FC<{ offering: OfferingAccountPreview }> = ({
  offering,
}) => (
  <div className="border-t border-divider pt-4 mb-4">
    <h5 className="mb-2.5">{offering.name}</h5>
    {offering.changed.length === 0 ? (
      <p className="mb-0">
        {translate(
          'Nothing changes: the offering sets these values itself or they stay the same.',
        )}
      </p>
    ) : (
      <>
        <PropertyList variant="summary" termWidth="xl" space={1.5}>
          {offering.changed.map((name) => {
            const setting = offering.settings[name];
            return (
              <PropertyItem
                key={name}
                label={SETTING_LABELS[name]?.() ?? name}
                value={
                  <>
                    <span className="text-quaternary">
                      {renderFieldOrDash(setting.before.value)}
                    </span>{' '}
                    → <strong>{renderFieldOrDash(setting.after.value)}</strong>
                  </>
                }
              />
            );
          })}
          <PropertyItem
            label={translate('New account')}
            value={propVal.list([
              renderFieldOrDash(offering.example.username),
              offering.example.home_directory,
              offering.example.login_shell,
            ])}
          />
          {offering.provider_accounts_kept > 0 && (
            <PropertyItem
              label={translate('Provider accounts unchanged')}
              value={propVal.count(offering.provider_accounts_kept)}
            />
          )}
          {offering.accounts_keeping_home_or_shell > 0 && (
            <PropertyItem
              label={translate('Keep their home and shell')}
              value={propVal.count(offering.accounts_keeping_home_or_shell)}
            />
          )}
        </PropertyList>
        {offering.renames.length > 0 && (
          <Card bordered className="overflow-hidden mt-3">
            <SimpleTable
              columns={getRenameColumns()}
              rows={offering.renames}
              rowKey="username"
            />
          </Card>
        )}
      </>
    )}
  </div>
);

/** What a change of the provider's account options would do. */
export const AccountOptionsPreviewResult: FC<{
  preview: AccountOptionsPreview;
}> = ({ preview }) => (
  <>
    {(preview.warnings ?? []).map((warning) => (
      <AlertItem
        key={warning}
        variant="warning"
        className="mb-3"
        title={warning}
      />
    ))}
    {preview.username_conflicts > 0 && (
      <AlertItem
        variant="warning"
        className="mb-3"
        title={translate(
          '{count} person(s) have different usernames on different offerings. Switching to per service provider accounts is refused until each keeps one: use Resolve conflicts below, or Accounts > Username conflicts.',
          { count: preview.username_conflicts },
        )}
      />
    )}
    {preview.offerings.map((offering) => (
      <OfferingPreview key={offering.uuid} offering={offering} />
    ))}
  </>
);
