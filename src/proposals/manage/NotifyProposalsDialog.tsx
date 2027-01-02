import { FC, useState } from 'react';
import { Form } from 'react-final-form';
import {
  NotifyProposalsRequest,
  NotifyProposalsResponse,
  proposalProtectedCallsNotifyProposals,
  SkippedProposal,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { formatErrorObject, getErrorBody } from '@/core/ErrorMessageFormatter';
import { required } from '@/core/validators';
import { RadioGroup, StringGroup, SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useNotify } from '@/store/notify';
import { SimpleTable } from '@/table/SimpleTable';

type Recipients = NonNullable<NotifyProposalsRequest['recipients']>;

interface NotifyProposalsValues {
  recipients: Recipients;
  subject: string;
  body: string;
}

interface NotifyProposalsDialogProps {
  resolve: {
    callUuid: string;
    proposalUuids: string[];
    /** Names the proposal in the title when the message is to one. */
    proposalName?: string;
    refetch?(): void;
  };
}

// A line break in a mail header would break the send; the backend refuses it.
const singleLine = (value?: string) =>
  value && /[\r\n]/.test(value)
    ? translate('Subject must be a single line.')
    : undefined;

const getTitle = (
  recipients: Recipients,
  count: number,
  proposalName?: string,
): string => {
  if (recipients === 'reviewers') {
    if (proposalName) {
      return translate('Message the reviewers of {name}', {
        name: proposalName,
      });
    }
    return count === 1
      ? translate('Message the reviewers of 1 proposal')
      : translate('Message the reviewers of {count} proposals', { count });
  }
  if (recipients === 'team') {
    if (proposalName) {
      return translate('Message the team of {name}', { name: proposalName });
    }
    return count === 1
      ? translate('Message the team of 1 proposal')
      : translate('Message the teams of {count} proposals', { count });
  }
  if (proposalName) {
    return translate('Message the applicants of {name}', {
      name: proposalName,
    });
  }
  return count === 1
    ? translate('Message the applicants of 1 proposal')
    : translate('Message the applicants of {count} proposals', { count });
};

const getSentMessage = (
  recipients: Recipients,
  count: number,
  proposalName?: string,
): string => {
  if (recipients === 'reviewers') {
    if (proposalName) {
      return translate(
        'The message is being sent to the reviewers of {name}.',
        { name: proposalName },
      );
    }
    return count === 1
      ? translate('The message is being sent to the reviewers of 1 proposal.')
      : translate(
          'The message is being sent to the reviewers of {count} proposals.',
          { count },
        );
  }
  if (recipients === 'team') {
    if (proposalName) {
      return translate('The message is being sent to the team of {name}.', {
        name: proposalName,
      });
    }
    return count === 1
      ? translate('The message is being sent to the team of 1 proposal.')
      : translate(
          'The message is being sent to the teams of {count} proposals.',
          { count },
        );
  }
  if (proposalName) {
    return translate('The message is being sent to the applicants of {name}.', {
      name: proposalName,
    });
  }
  return count === 1
    ? translate('The message is being sent to the applicants of 1 proposal.')
    : translate(
        'The message is being sent to the applicants of {count} proposals.',
        { count },
      );
};

/** The proposals the message did not go out for, once it has been sent. */
const SkippedProposals: FC<{ skipped: SkippedProposal[]; sent: number }> = ({
  skipped,
  sent,
}) => (
  <ModalDialog
    title={
      skipped.length === 1
        ? translate('Not sent for 1 proposal')
        : translate('Not sent for {count} proposals', {
            count: skipped.length,
          })
    }
    footer={<CloseDialogButton variant="primary" label={translate('Close')} />}
  >
    {sent > 0 && (
      <p className="mb-3">
        {sent === 1
          ? translate('The message is being sent for 1 other proposal.')
          : translate(
              'The message is being sent for {count} other proposals.',
              {
                count: sent,
              },
            )}
      </p>
    )}
    <div className="max-h-96 overflow-y-auto">
      <SimpleTable<SkippedProposal>
        rows={skipped}
        rowKey="proposal_uuid"
        columns={[
          {
            title: translate('Proposal'),
            render: ({ row }) => <>{row.proposal_name || row.proposal_uuid}</>,
          },
          {
            title: translate('Reason'),
            render: ({ row }) => <>{row.reason}</>,
          },
        ]}
      />
    </div>
  </ModalDialog>
);

/**
 * A call manager's own message to the applicants or the reviewers of the
 * chosen proposals: one mail per recipient per proposal. A message to the
 * applicants is recorded on each proposal's activity, which they read too;
 * one to the reviewers is recorded for the call team alone.
 */
export const NotifyProposalsDialog: FC<NotifyProposalsDialogProps> = ({
  resolve: { callUuid, proposalUuids, proposalName, refetch },
}) => {
  const count = proposalUuids.length;
  const { showSuccess, showError, showErrorResponse } = useNotify();
  const { closeDialog } = useModal();
  // Set once the message went out with some proposals left out: the dialog
  // then lists them, for the manager to follow up another way.
  const [result, setResult] = useState<NotifyProposalsResponse>();
  const send = useManagedMutation<
    { data: NotifyProposalsResponse },
    any,
    NotifyProposalsValues
  >({
    mutationFn: (values) =>
      proposalProtectedCallsNotifyProposals({
        path: { uuid: callUuid },
        body: { proposal_uuids: proposalUuids, ...values },
      }),
    closeModal: false,
    onSuccess: ({ data }, { recipients }) => {
      const notified = data?.proposals_notified ?? 0;
      if (notified) {
        showSuccess(getSentMessage(recipients, notified, proposalName));
      }
      if (data?.skipped_proposals?.length) {
        setResult(data);
      } else {
        closeDialog();
      }
    },
    // A refusal says why in words of its own -- mail switched off on the
    // site, a subject that is not one line -- so it is shown as said, not
    // behind the status line the shared formatter puts first.
    onError: (error) => {
      const title = translate('Unable to send the message.');
      const status = error?.status ?? error?.response?.status;
      const body = status === 400 ? getErrorBody(error) : undefined;
      const reason = body ? formatErrorObject(body) : '';
      if (reason) {
        showError(`${title} ${reason}`);
      } else {
        showErrorResponse(error, title);
      }
    },
    refetch,
  });

  if (result) {
    return (
      <SkippedProposals
        skipped={result.skipped_proposals}
        sent={result.proposals_notified}
      />
    );
  }

  return (
    <Form<NotifyProposalsValues>
      onSubmit={(values) => send.mutate(values)}
      initialValues={{ recipients: 'applicant' }}
    >
      {({ handleSubmit, values: { recipients } }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={getTitle(recipients, count, proposalName)}
            footer={
              <>
                <CloseDialogButton variant="tertiary" />
                <SubmitButton
                  submitting={send.isPending}
                  label={translate('Send')}
                />
              </>
            }
          >
            <RadioGroup
              name="recipients"
              label={translate('Send to')}
              required
              choices={[
                {
                  value: 'applicant',
                  label: translate('The applicant'),
                  description: translate(
                    "The proposal's author, or its managers once the author has left the team, with the roles the call copies on mail to the applicant.",
                  ),
                },
                {
                  value: 'team',
                  label: translate('The whole proposal team'),
                  description: translate('Everyone on the proposal team now.'),
                },
                {
                  value: 'reviewers',
                  label: translate('The reviewers'),
                  description: translate(
                    'Everyone whose review of the proposal is in progress or submitted. Each gets a mail of their own, naming no other reviewer.',
                  ),
                },
              ]}
            />
            {recipients === 'reviewers' && (
              <AlertItem
                type="floating"
                variant="info"
                className="mb-4"
                title={translate(
                  'The applicants do not see a message to the reviewers.',
                )}
              />
            )}
            <StringGroup
              name="subject"
              label={translate('Subject')}
              required
              maxLength={255}
              validate={(value) => required(value) || singleLine(value)}
            />
            <TextGroup
              name="body"
              label={translate('Message')}
              required
              validate={required}
              description={
                recipients === 'reviewers'
                  ? translate(
                      'Each mail links to the reviewer’s own review. That you sent it is recorded for the call team, with the subject.',
                    )
                  : translate(
                      'Each mail links to its proposal. The proposal activity records that you sent it, with the subject.',
                    )
              }
            />
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
