import { FC } from 'react';
// import { QuestionAdmin } from 'waldur-js-client';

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

export const questionInitialValues = (r) => ({
  description: r.description,
  user_guidance: r.user_guidance,
  question_type: r.question_type,
  required: r.required || false,
  order: r.order,
  review_answer_value: r.review_answer_value as any,
  options: r.question_options.map((opt) => opt.label),
  min_value: r.min_value,
  max_value: r.max_value,
  allowed_file_types: r.allowed_file_types ?? [],
  allowed_mime_types: r.allowed_mime_types ?? [],
  max_file_size_mb: r.max_file_size_mb ?? undefined,
  max_files_count: r.max_files_count ?? undefined,
  min_files_count: r.min_files_count ?? undefined,
  min_selections: r.min_selections ?? undefined,
  max_selections: r.max_selections ?? undefined,
  max_pdf_pages: r.max_pdf_pages ?? undefined,
  // Saving sends these for their types: left out here, an edit would reset
  // them to the defaults.
  likert_scale_length: r.likert_scale_length ?? undefined,
  likert_low_label: r.likert_low_label ?? undefined,
  likert_high_label: r.likert_high_label ?? undefined,
  likert_allow_na: r.likert_allow_na ?? undefined,
  rich_text_char_limit: r.rich_text_char_limit ?? undefined,
  rich_text_toolbar_level: r.rich_text_toolbar_level || undefined,
  dependency_logic_operator: r.dependency_logic_operator,
  parent: r.parent ?? null,
  section: r.section ?? null,
  min_items: r.min_items ?? undefined,
  max_items: r.max_items ?? undefined,
  column_totals: r.column_totals ?? [],
  unique_columns: r.unique_columns ?? [],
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
