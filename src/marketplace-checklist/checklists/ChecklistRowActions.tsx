import { ActionsDropdown } from '@/table/ActionsDropdown';

import { CHECKLIST_FLAGS } from '../utils';

import { AddQuestionAction } from './AddQuestionAction';
import { ChecklistChangeStatusAction } from './ChecklistChangeStatusAction';
import { ChecklistDeleteAction } from './ChecklistDeleteAction';
import { ChecklistDuplicateAction } from './ChecklistDuplicateAction';
import { ChecklistEditAction } from './ChecklistEditAction';

export const ChecklistRowActions = ({ row, fetch }) => {
  return (
    <ActionsDropdown
      row={row}
      refetch={fetch}
      actions={[
        AddQuestionAction,
        ChecklistEditAction,
        ChecklistDuplicateAction,
        CHECKLIST_FLAGS.checklistActionChangeStatus &&
          ChecklistChangeStatusAction,
        ChecklistDeleteAction,
      ].filter(Boolean)}
    />
  );
};
