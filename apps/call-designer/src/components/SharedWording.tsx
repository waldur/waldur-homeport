import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { WorkflowDescriptionStep } from 'waldur-js-client';
import { SectionCard } from 'waldur-layout';
import {
  CustomisedMark,
  mailKeyOf,
  MailTarget,
  STEP_MAIL,
  stepsWording,
  useMailTypes,
} from 'waldur-proposals';
import { Column, renderFieldOrDash, Table, useRowsTable } from 'waldur-table';
import { AlertItem, LinkButton, LoadingSpinner } from 'waldur-ui';

import { EditableCall, isArchived } from '../queries';

import { useOpenOtherMail } from './OtherMail';

interface SharedMail {
  key: string;
  variant: string;
  name: string;
  /** The enabled rules that send it, and the steps they are of. */
  rules: number;
  sendingSteps: number;
  /** Whether the call words it. */
  customised: boolean;
  /** The steps that word it themselves, and the mail of each. */
  steps: { key: string; name: string; target: MailTarget }[];
}

/** The mail of a step that words it itself: as one of its rules sends it, or
 * on the step's start when none does. Such a wording is still sent, for a
 * request for changes for one, and only this way leads to it. */
const stepMail = (
  step: string,
  stepName: string,
  variant: string,
  steps: WorkflowDescriptionStep[],
): MailTarget => {
  const rules = (
    steps.find(({ key }) => key === step)?.notifications ?? []
  ).filter((rule) => rule.variant === variant);
  const rule = rules.find(({ enabled }) => enabled) ?? rules[0];
  return {
    step,
    stepName,
    trigger: rule?.trigger ?? 'step_started',
    recipient:
      rule?.recipient ??
      (variant === 'applicant' ? 'applicant' : 'call_managers'),
    daysBefore: rule?.days_before ?? null,
    mailType: STEP_MAIL,
    variant,
  };
};

const sentBy = ({ rules, sendingSteps }: SharedMail) =>
  !rules
    ? translate('No rule')
    : rules === 1
      ? translate('1 rule')
      : sendingSteps === 1
        ? translate('{rules} rules of 1 step', { rules })
        : translate('{rules} rules of {steps} steps', {
            rules,
            steps: sendingSteps,
          });

/**
 * The two mails the rules of every step send, one to the applicant and one to
 * the call team: whether the call words each, and which steps word it
 * themselves.
 */
export const SharedWording = ({
  call,
  steps,
}: {
  call: EditableCall;
  steps: WorkflowDescriptionStep[];
}) => {
  const canEdit = !isArchived(call);
  // Worded in the portal too, usually open in another tab.
  const mailTypes = useMailTypes(call.uuid, 'always');
  const openMail = useOpenOtherMail(call.uuid, canEdit);
  const rows = useMemo<SharedMail[]>(
    () =>
      [
        { variant: 'applicant', name: translate('To the applicant') },
        {
          variant: 'call_team',
          name: translate('To the call team and evaluators'),
        },
      ].map(({ variant, name }) => {
        const key = mailKeyOf({ mailType: STEP_MAIL, variant });
        const mailType = mailTypes.data?.find((type) => type.key === key);
        const sending = steps
          .filter((step) => step.enabled)
          .map((step) =>
            step.notifications.filter(
              (rule) => rule.enabled && rule.variant === variant,
            ),
          )
          .filter((rules) => rules.length);
        return {
          key,
          variant,
          name,
          rules: sending.flat().length,
          sendingSteps: sending.length,
          customised: Boolean(
            mailType?.override && mailType.override.enabled !== false,
          ),
          steps: stepsWording(mailType).map(({ step, step_name }) => ({
            key: step,
            name: step_name,
            target: stepMail(step, step_name, variant, steps),
          })),
        };
      }),
    [steps, mailTypes.data],
  );
  const tableProps = useRowsTable(`CallSharedWording-${call.uuid}`, rows, rows);
  const columns = useMemo<Column<SharedMail>[]>(
    () => [
      {
        title: translate('Mail'),
        rowHeader: true,
        ellipsis: false,
        render: ({ row }) => <span className="text-primary">{row.name}</span>,
      },
      { title: translate('Sent by'), render: ({ row }) => <>{sentBy(row)}</> },
      {
        title: translate('Wording'),
        render: ({ row }) =>
          row.customised ? (
            <CustomisedMark />
          ) : (
            <span className="text-quaternary">{translate('Default')}</span>
          ),
      },
      {
        title: translate('Steps with their own wording'),
        ellipsis: false,
        render: ({ row }) =>
          row.steps.length ? (
            <div className="flex flex-wrap gap-x-3 gap-y-1 py-1">
              {row.steps.map(({ key, name, target }) => (
                <LinkButton
                  key={key}
                  onClick={() =>
                    openMail(
                      target,
                      translate('{step}: {mail}', {
                        step: name,
                        mail: row.name,
                      }),
                      canEdit ? 'wording' : 'preview',
                    )
                  }
                >
                  {name}
                </LinkButton>
              ))}
            </div>
          ) : (
            <>{renderFieldOrDash(null)}</>
          ),
      },
      {
        id: 'open',
        title: canEdit ? translate('See or customize') : translate('Preview'),
        render: ({ row }) => (
          <LinkButton
            aria-label={
              canEdit
                ? translate('Change the wording: {mail}', { mail: row.name })
                : translate('Mail: {mail}', { mail: row.name })
            }
            onClick={() =>
              openMail(
                { mailType: STEP_MAIL, variant: row.variant },
                translate('Step mail: {mail}', { mail: row.name }),
                canEdit ? 'wording' : 'preview',
              )
            }
          >
            {canEdit ? translate('Change the wording') : translate('Mail')}
          </LinkButton>
        ),
      },
    ],
    [canEdit, openMail],
  );
  return (
    <SectionCard
      title={translate('Shared wording')}
      description={translate(
        'Every rule above sends one of these two mails, and some of the other mail does too. A step can word its own in place of them.',
      )}
    >
      {mailTypes.isLoading ? (
        <LoadingSpinner />
      ) : mailTypes.isLoadingError ? (
        <AlertItem
          variant="error"
          title={translate("Unable to load the call's wording.")}
        />
      ) : (
        <Table<SharedMail>
          {...tableProps}
          rows={rows}
          rowKey="key"
          columns={columns}
          verboseName={translate('Mails')}
          hideTitle
          hasActionBar={false}
          hasPagination={false}
          cardBordered={false}
          bodyClassName="p-0"
          minHeight="auto"
        />
      )}
    </SectionCard>
  );
};
