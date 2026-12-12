import { CopyIcon } from '@phosphor-icons/react';
import { checklistsAdminQuestionsDuplicate } from 'waldur-js-client';

import { CHECKLIST_TABLE_ID } from 'waldur-projects';

import { translate } from '@/i18n';
import { QUESTION_FORM_ID } from '@/marketplace-checklist/constants';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';

import {
  QuestionFormDialog,
  questionDialogResolve,
  questionInitialValues,
} from './QuestionEditAction';

export const QuestionDuplicateAction = ({ row, refetch }) => {
  const { openDialog } = useModal();
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      checklistsAdminQuestionsDuplicate({ path: { uuid: row.uuid } }).then(
        (response) => response.data,
      ),
    invalidateQueries: [
      { queryKey: ['ChecklistQuestions', row.checklist_uuid] },
      { queryKey: ['table', CHECKLIST_TABLE_ID] },
    ],
    refetch,
    successMessage: translate('Question has been duplicated.'),
    errorMessage: translate('Unable to duplicate question.'),
    // The copy reads like the original: open it to be changed right away.
    onSuccess: (copy) =>
      openDialog(QuestionFormDialog, {
        resolve: questionDialogResolve(copy),
        initialValues: questionInitialValues(copy),
        size: 'lg',
        formId: QUESTION_FORM_ID,
      }),
  });

  return (
    <ActionItem
      title={translate('Duplicate')}
      action={mutate}
      disabled={isPending}
      iconNode={<CopyIcon weight="bold" />}
    />
  );
};
