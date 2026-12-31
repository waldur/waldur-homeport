import arrayMutators from 'final-form-arrays';
import { FC, ReactNode, useCallback, useRef, useState } from 'react';
import { Form, FormSpy } from 'react-final-form';
import { translate } from 'waldur-i18n-runtime';
import { useNotify } from 'waldur-notifications';
import { ModalDialog } from 'waldur-ui';

import {
  getWarningSignature,
  isExistingRoleBlocking,
  shouldHoldForWarnings,
} from '../existingRoles';

import { InviteDialogFooter, UseBlockedReason } from './InviteDialogFooter';
import { InviteMessage } from './InviteMessage';
import { InviteRowsProps } from './InviteRows';
import { InviteRowsGroup } from './InviteRowsGroup';
import { InviteRow } from './inviteTypes';
import { isVerdictForRow } from './rowVerdicts';
import { useSendInvitations } from './useSendInvitations';

import './InviteDialog.scss';

export interface InviteDialogProps extends Omit<InviteRowsProps, 'disabled'> {
  /** What the roles that are neither an organization's nor a project's are
   * held on: a call, a proposal, an offering, … */
  scope?: { url: string };
  /** The scope's name, said in the title. */
  scopeLabel?: string;
  /** The deployment allows one role per person and scope. */
  onlyOneRole?: boolean;
  /** Shown above the rows, e.g. an import that fills them. */
  renderTop?(setRows: (rows: Partial<InviteRow>[]) => void): ReactNode;
  /** Shown below them, given the roles picked. */
  renderHint?(roleNames: string[]): ReactNode;
  /** A hook that says why these rows can't be sent, for a rule of the
   * frontend's own. Pass the same one on every render. */
  useBlockedReason?: UseBlockedReason;
  /** Passed to it: the project of a row that names none. */
  defaultProjectUuid?: string;
  refetch?(): void;
}

const initialValues = { rows: [{}] };

const useNoBlockedReason: UseBlockedReason = () => undefined;

/** Invites people by email, each to a role: first whom, then the message. */
export const InviteDialog: FC<InviteDialogProps> = ({
  scope,
  scopeLabel,
  customer,
  project,
  roles,
  civilNumber,
  onlyOneRole = false,
  renderTop,
  renderHint,
  useBlockedReason = useNoBlockedReason,
  defaultProjectUuid,
  refetch,
}) => {
  const { showErrorResponse } = useNotify();
  const { checkDuplicates, createInvitations } = useSendInvitations({
    scope,
    customer,
    refetch,
  });

  const [step, setStep] = useState<1 | 2>(1);
  const [isCheckingDuplicates, setIsCheckingDuplicates] = useState(false);
  const rowsSnapshotRef = useRef<string>('');
  const acknowledgedWarningsRef = useRef<string>('');

  const handleContinueClick = useCallback(
    async (formApi: {
      getState: () => { values: { rows?: InviteRow[] }; valid?: boolean };
      change: (name: string, value: unknown) => void;
    }) => {
      const formValues = formApi.getState().values;
      const rows = formValues.rows ?? [];

      // 1. In-form duplicates: (email + role + project) that appear more than once – checked only on Continue
      const pairCounts = new Map<string, number>();
      rows.forEach((row: InviteRow) => {
        const email = row?.email?.trim();
        const roleUuid = row?.role_project?.role?.uuid;
        if (email && roleUuid) {
          // A project role is a separate invitation in each project.
          const projectUuid =
            row.role_project.role.content_type === 'project'
              ? (row.role_project.project?.uuid ?? '')
              : '';
          const key = `${email}\0${roleUuid}\0${projectUuid}`;
          pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
        }
      });
      const duplicateInFormPairs = Array.from(pairCounts.entries())
        .filter(([, count]) => count > 1)
        .map(([key]) => {
          const [email, roleUuid, projectUuid] = key.split('\0');
          return { email, roleUuid, projectUuid };
        });

      if (duplicateInFormPairs.length > 0) {
        formApi.change('_duplicateInFormEmails', duplicateInFormPairs);
        rows.forEach((row: InviteRow, i: number) => {
          if (row?.email) {
            formApi.change(`rows.${i}.email`, row.email);
          }
        });
        return false;
      }

      formApi.change('_duplicateInFormEmails', undefined);

      setIsCheckingDuplicates(true);
      try {
        const { duplicatePairs, existingRoleHits } = await checkDuplicates(
          formValues as Parameters<typeof checkDuplicates>[0],
        );

        // The same role is rejected by the backend unconditionally, and a
        // different one whenever multiple roles per scope are disabled. Anything
        // else is legitimate, so it only warns and never gates Continue.
        const blockingRoleHits = existingRoleHits.filter((hit) =>
          isExistingRoleBlocking(hit, onlyOneRole),
        );
        const warningRoleHits = existingRoleHits.filter(
          (hit) => !isExistingRoleBlocking(hit, onlyOneRole),
        );
        // Warnings live on the row list, which only exists on step 1, so they
        // are always written before deciding whether to advance.
        formApi.change(
          '_existingRoleWarnings',
          warningRoleHits.length > 0 ? warningRoleHits : undefined,
        );
        const warningSignature = getWarningSignature(warningRoleHits);

        if (duplicatePairs.length > 0 || blockingRoleHits.length > 0) {
          formApi.change(
            '_duplicateEmails',
            duplicatePairs.length > 0 ? duplicatePairs : undefined,
          );
          formApi.change(
            '_existingRoleBlocks',
            blockingRoleHits.length > 0 ? blockingRoleHits : undefined,
          );
          // Warnings are not counted as seen here: the list only moves to
          // another page when the current one has nothing flagged, so a
          // warning elsewhere may never have been on screen. The Continue
          // after the errors are fixed holds for them once.
          rows.forEach((row: InviteRow, i: number) => {
            const isFlagged = [...duplicatePairs, ...blockingRoleHits].some(
              (verdict) => isVerdictForRow(verdict, row),
            );
            if (isFlagged) {
              formApi.change(`rows.${i}.email`, row.email);
            }
          });
          return false;
        }
        formApi.change('_duplicateEmails', undefined);
        formApi.change('_existingRoleBlocks', undefined);

        // Advancing unmounts the row list, so hold on step 1 the first time a
        // warning shows up. A second Continue goes through: these invitations
        // are legitimate, the inviter just gets told before sending them.
        if (
          shouldHoldForWarnings(
            warningRoleHits,
            acknowledgedWarningsRef.current,
          )
        ) {
          acknowledgedWarningsRef.current = warningSignature;
          return false;
        }
        acknowledgedWarningsRef.current = warningSignature;
        return true;
      } catch (e) {
        showErrorResponse(
          e,
          translate('Unable to check for duplicate invitations.'),
        );
        return false;
      } finally {
        setIsCheckingDuplicates(false);
      }
    },
    [checkDuplicates, onlyOneRole, showErrorResponse],
  );

  return (
    <Form
      onSubmit={createInvitations}
      initialValues={initialValues}
      mutators={{ ...arrayMutators }}
      render={({ handleSubmit, submitting, valid, form }) => (
        <form onSubmit={handleSubmit} className="invite-dialog">
          <ModalDialog
            title={
              scopeLabel
                ? translate('Invite users to {label}', {
                    label: scopeLabel,
                  })
                : translate('Invite by email')
            }
            subtitle={translate(
              "We'll email them instructions and a link to accept the invitation.",
            )}
            footer={
              <InviteDialogFooter
                useBlockedReason={useBlockedReason}
                defaultProjectUuid={defaultProjectUuid}
                setStep={setStep}
                step={step}
                submitting={submitting}
                valid={valid}
                isCheckingDuplicates={isCheckingDuplicates}
                onContinueClick={() => handleContinueClick(form)}
              />
            }
          >
            {step === 1 && renderTop?.((rows) => form.change('rows', rows))}
            {step === 1 && (
              <FormSpy
                subscription={{ values: true }}
                onChange={(state) => {
                  const rows = (state.values?.rows ?? []) as InviteRow[];
                  const snapshot = rows
                    .map(
                      (r) =>
                        `${r?.email ?? ''}\0${r?.role_project?.role?.uuid ?? ''}`,
                    )
                    .join('\n');
                  const prev = rowsSnapshotRef.current;
                  if (prev !== '' && prev !== snapshot) {
                    rowsSnapshotRef.current = snapshot;
                    rows.forEach((row: InviteRow, i: number) => {
                      if (row?.email) {
                        form.change(`rows.${i}.email`, row.email);
                      }
                    });
                  } else if (prev === '') {
                    rowsSnapshotRef.current = snapshot;
                  }
                }}
              />
            )}
            <div>
              {step === 1 ? (
                <InviteRowsGroup
                  roles={roles}
                  customer={customer}
                  project={project}
                  civilNumber={civilNumber}
                  disabled={submitting}
                />
              ) : step === 2 ? (
                <InviteMessage />
              ) : null}
            </div>
            {renderHint && (
              <FormSpy subscription={{ values: true }}>
                {({ values }) =>
                  renderHint(
                    ((values.rows ?? []) as InviteRow[]).map(
                      (row) => row?.role_project?.role?.name,
                    ),
                  )
                }
              </FormSpy>
            )}
          </ModalDialog>
        </form>
      )}
    />
  );
};
