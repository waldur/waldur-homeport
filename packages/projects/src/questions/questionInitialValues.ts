import { QuestionAdmin } from 'waldur-js-client';

import { ChecklistQuestionForm } from './types';

/** A stored question as the editor's form holds it. */
export const questionInitialValues = (
  r: QuestionAdmin,
): ChecklistQuestionForm =>
  ({
    description: r.description,
    user_guidance: r.user_guidance,
    question_type: r.question_type,
    required: r.required || false,
    required_when: Boolean(r.required_when_question),
    required_when_question: r.required_when_question ?? null,
    required_when_operator: r.required_when_operator || '',
    required_when_value: r.required_when_value,
    order: r.order,
    review_answer_value: r.review_answer_value as any,
    options: r.question_options.map((opt) => opt.label),
    min_value: r.min_value,
    max_value: r.max_value,
    integer_only: r.integer_only ?? false,
    min_length: r.min_length ?? undefined,
    max_length: r.max_length ?? undefined,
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
    export_alias: r.export_alias || '',
    autofill_source: r.autofill_source || undefined,
    prefill_from: r.prefill_from ?? null,
    hidden_from_applicant: r.hidden_from_applicant ?? false,
    min_items: r.min_items ?? undefined,
    max_items: r.max_items ?? undefined,
    column_totals: r.column_totals ?? [],
    unique_columns: r.unique_columns ?? [],
    sum_of: r.sum_of ?? [],
  }) as unknown as ChecklistQuestionForm;
