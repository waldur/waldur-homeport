import { WarningOctagonIcon } from '@phosphor-icons/react';
import { InvalidateQueryFilters } from '@tanstack/react-query';
import { FC, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { assignmentItemsAccept, MyAssignmentItem } from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import {
  AlertItem,
  BaseButton,
  Checkbox,
  CloseDialogButton,
  ModalDialog,
  useModal,
} from 'waldur-ui';

import { CoiDeclaration } from '../CoiDeclaration';

import { ConflictCheckCard } from './ConflictCheckCard';
import { ReportConflictDialog } from './ReportConflictDialog';

interface AcceptAssignmentDialogProps {
  resolve: {
    item: MyAssignmentItem;
    /** The call the proposal is to. */
    callUuid?: string;
    /** The app's own queries that list the assignment, to read again. */
    invalidateQueries?: InvalidateQueryFilters[];
  };
}

/**
 * A reviewer accepts an assignment on a call that asks them to declare having
 * no conflict of interest: what the call lets them read to decide, the
 * declaration to confirm, and reporting a conflict next to it. The proposal
 * opens once they accept.
 */
export const AcceptAssignmentDialog: FC<AcceptAssignmentDialogProps> = ({
  resolve: { item, callUuid, invalidateQueries },
}) => {
  const { openDialog } = useModal();
  // What there is to decide on is given while no conflict is on record.
  const conflictOnRecord = !item.conflict_check;
  const [confirmed, setConfirmed] = useState(false);
  const accept = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      assignmentItemsAccept({
        path: { uuid: item.uuid },
        body: { coi_confirmed: true },
      }),
    successMessage: translate(
      'Assignment accepted. The proposal is now open to you.',
    ),
    errorMessage: translate('Unable to accept.'),
    invalidateQueries,
  });

  return (
    <ModalDialog
      title={translate('Accept assignment')}
      footer={
        <>
          <CloseDialogButton />
          <BaseButton
            label={translate('Report a conflict')}
            iconNode={<WarningOctagonIcon weight="bold" />}
            variant="secondary"
            size="lg"
            disabled={accept.isPending}
            disabledReason={translate('Please wait...')}
            onClick={() =>
              openDialog(ReportConflictDialog, {
                resolve: {
                  item,
                  invalidateQueries,
                  // It takes this dialog's place, so Cancel brings it back.
                  onCancel: () =>
                    openDialog(AcceptAssignmentDialog, {
                      resolve: { item, invalidateQueries },
                      size: 'lg',
                    }),
                },
                size: 'md',
              })
            }
          />
          <BaseButton
            label={translate('Accept assignment')}
            variant="primary"
            size="lg"
            pending={accept.isPending}
            disabled={conflictOnRecord || !confirmed}
            disabledReason={
              conflictOnRecord
                ? translate(
                    "The call's managers have to settle the conflict first.",
                  )
                : translate(
                    'Confirm that you have no conflict of interest to accept.',
                  )
            }
            onClick={() => accept.mutate()}
          />
        </>
      }
    >
      {item.conflict_check ? (
        <>
          <div className="mb-4">
            <ConflictCheckCard
              check={item.conflict_check}
              callUuid={callUuid}
            />
          </div>
          <CoiDeclaration
            text={item.coi_declaration_text}
            fallback={translate(
              'I confirm that I have no conflict of interest with the proposal {proposal}: no personal, professional or financial tie to its applicants that could bias my evaluation.',
              { proposal: item.proposal_name },
            )}
          />
          <Checkbox
            className="mt-4"
            checked={confirmed}
            onCheckedChange={setConfirmed}
            label={translate('I confirm the declaration above')}
          />
        </>
      ) : (
        <AlertItem
          variant="warning"
          type="floating"
          title={translate('A conflict of interest is on record')}
          body={translate(
            "It is between you and the proposal {proposal}. You can accept once the call's managers have dismissed or waived it.",
            { proposal: item.proposal_name },
          )}
        />
      )}
    </ModalDialog>
  );
};
