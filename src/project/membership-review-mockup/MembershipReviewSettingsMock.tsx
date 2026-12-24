import { FC, useState } from 'react';

import {
  Badge,
  PropertyCard,
  RadioGroup,
  SegmentedControl,
  Switch,
} from 'waldur-ui';

import { translate } from '@/i18n';

const ReadOnlyNote: FC = () => (
  <p className="mt-3 text-sm text-tertiary">
    {translate(
      'Only organization owners and staff can change this. Ask an owner of Example University.',
    )}
  </p>
);

/** Organization → Settings → Membership review, next to Project digest. */
export const OrganizationMembershipReviewSettingsMock: FC = () => {
  const [canEdit, setCanEdit] = useState<'owner' | 'member'>('owner');
  const [enabled, setEnabled] = useState(true);
  const [emails, setEmails] = useState(false);
  const readOnly = canEdit === 'member';

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Badge variant="warning" shape="pill">
          {translate('Sample data')}
        </Badge>
        <SegmentedControl
          size="sm"
          aria-label={translate('Viewed as')}
          options={[
            { value: 'owner', label: translate('As owner') },
            {
              value: 'member',
              label: translate('As someone who may not change it'),
            },
          ]}
          value={canEdit}
          onValueChange={(value) => setCanEdit(value as 'owner' | 'member')}
        />
      </div>
      <PropertyCard
        bordered
        title={translate('Membership review')}
        description={translate(
          'Every quarter, the people who may remove members of a project confirm who still belongs to it. If nobody on the team may, the organization’s owners review it.',
        )}
      >
        <div className="flex flex-col gap-5">
          <Switch
            checked={enabled}
            onCheckedChange={setEnabled}
            disabled={readOnly}
            label={translate('Review project members every quarter')}
            description={translate(
              'Applies to every project of this organization. A project can also have reviews switched on by itself.',
            )}
          />
          {enabled && (
            <Switch
              checked={emails}
              onCheckedChange={setEmails}
              disabled={readOnly}
              label={translate('Email people about their reviews')}
              description={translate(
                'One email when a review is due and one when it is overdue. Without it, reviews appear only in Pending tasks and on the project. People who turned off email notifications get none.',
              )}
            />
          )}
        </div>
        {readOnly && <ReadOnlyNote />}
      </PropertyCard>
    </>
  );
};

type ProjectSetting = 'organization' | 'on';

/** Project → Settings: follows the organization, or on for this project only. */
export const ProjectMembershipReviewSettingsMock: FC = () => {
  const [orgEnabled, setOrgEnabled] = useState<'on' | 'off'>('off');
  const [setting, setSetting] = useState<ProjectSetting>('organization');

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <span className="text-sm text-tertiary">
          {translate('Organization setting')}
        </span>
        <SegmentedControl
          size="sm"
          aria-label={translate('Organization setting')}
          options={[
            { value: 'off', label: translate('Off') },
            { value: 'on', label: translate('On') },
          ]}
          value={orgEnabled}
          onValueChange={(value) => setOrgEnabled(value as 'on' | 'off')}
        />
      </div>
      <PropertyCard
        bordered
        title={translate('Membership review')}
        description={translate(
          'Every quarter, the people who may remove members of this project confirm who still belongs to it.',
        )}
      >
        {orgEnabled === 'on' ? (
          <p className="text-secondary">
            {translate(
              'On for every project of Example University, so this project is reviewed every quarter. Its owners decide this.',
            )}
          </p>
        ) : (
          <RadioGroup
            aria-label={translate('Membership review')}
            value={setting}
            onValueChange={(value) => setSetting(value as ProjectSetting)}
            options={[
              {
                value: 'organization',
                label: translate('Follow the organization (off)'),
              },
              {
                value: 'on',
                label: translate('Review this project every quarter'),
                description: translate(
                  'Emails follow the organization’s setting: off.',
                ),
              },
            ]}
          />
        )}
      </PropertyCard>
    </>
  );
};
