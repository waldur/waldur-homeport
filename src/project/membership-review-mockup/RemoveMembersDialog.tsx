import { UserMinusIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { SimpleTable } from '@/table/SimpleTable';

import { MockMember } from './mockData';

interface RemoveMembersDialogProps {
  resolve: { members: MockMember[]; kept: number };
}

export const RemoveMembersDialog: FC<RemoveMembersDialogProps> = ({
  resolve: { members, kept },
}) => (
  <ModalDialog
    title={
      members.length === 1
        ? translate('Remove 1 person and complete the review?')
        : members.length
          ? translate('Remove {count} people and complete the review?', {
              count: members.length,
            })
          : translate('Complete the review?')
    }
    subtitle={translate(
      '{kept} of {total} members stay on the project. The review is recorded with your name and today’s date.',
      { kept, total: kept + members.length },
    )}
    iconNode={<UserMinusIcon weight="bold" />}
    iconColor={members.length ? 'danger' : 'primary'}
    footer={
      <>
        <CloseDialogButton label={translate('Back to the review')} />
        <BaseButton
          variant={members.length ? 'danger' : 'primary'}
          label={
            members.length
              ? translate('Remove and complete')
              : translate('Complete review')
          }
          size="lg"
        />
      </>
    }
  >
    {members.length > 0 && (
      <>
        <p className="mb-3 text-secondary">
          {translate('Right away, the people below lose:')}
        </p>
        <ul className="mb-4 list-disc ps-5 text-secondary">
          <li>{translate('access to the project and its resources')}</li>
          <li>
            {translate(
              'their accounts on the project’s resources, which providers close after their own retention period',
            )}
          </li>
          <li>{translate('the project’s notifications and chat rooms')}</li>
        </ul>
        <div className="max-h-60 overflow-y-auto">
          <SimpleTable<MockMember>
            rows={members}
            columns={[
              {
                title: translate('Member'),
                render: ({ row }) => <>{row.full_name}</>,
              },
              {
                title: translate('Role'),
                render: ({ row }) => <>{row.role}</>,
              },
            ]}
          />
        </div>
      </>
    )}
  </ModalDialog>
);
