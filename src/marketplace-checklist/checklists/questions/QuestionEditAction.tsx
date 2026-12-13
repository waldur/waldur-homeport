import { FC } from 'react';
// import { QuestionAdmin } from 'waldur-js-client';

import { questionInitialValues } from 'waldur-projects';

import { EditModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { QUESTION_FORM_ID } from '@/marketplace-checklist/constants';

export const QuestionFormDialog = lazyComponent(() =>
  import('waldur-projects/question-editor').then((module) => ({
    default: module.QuestionFormDialog,
  })),
);

// Also used to open the dialog on a copy just made.
export const questionDialogResolve = (r) => ({
  question: r,
  checklist: {
    uuid: r.checklist_uuid,
    name: r.checklist_name,
    url: r.checklist,
    checklist_type: r.checklist_type,
  },
});

interface QuestionEditActionProps {
  // Revert this after updating sdk
  // row: QuestionAdmin;
  row: any;
}

export const QuestionEditAction: FC<QuestionEditActionProps> = ({ row }) => (
  <EditModalButton
    dialog={QuestionFormDialog}
    row={row}
    buildResolve={questionDialogResolve}
    getInitialValues={questionInitialValues}
    size="lg"
    formId={QUESTION_FORM_ID}
  />
);
