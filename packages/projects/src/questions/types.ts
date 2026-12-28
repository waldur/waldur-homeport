import {
  AutofillSourceEnum,
  ChecklistOperators,
  DependencyLogicOperatorEnum,
  QuestionAdmin,
  QuestionOptionsAdmin,
  QuestionTypeEnum,
  RichTextToolbarLevelEnum,
} from 'waldur-js-client';

export type LikertScaleLength = 3 | 5 | 7;

/** A Likert question's scale, as the question stores it. */
export interface LikertConfig {
  likert_scale_length?: LikertScaleLength;
  likert_low_label?: string;
  likert_high_label?: string;
  likert_allow_na?: boolean;
}

export type AtLeast<T, K extends keyof T> = Partial<T> & Pick<T, K>;

// What the visibility tab needs of another question: a saved one, or an unsaved
// one keyed by its local key in uuid and url.
export type VisibilityQuestion = Pick<
  QuestionAdmin,
  'uuid' | 'url' | 'description' | 'question_type'
> & {
  question_options?: Array<Pick<QuestionOptionsAdmin, 'uuid' | 'label'>>;
};

export interface ChecklistQuestionForm {
  description: string; // Question
  user_guidance?: string;
  question_type: QuestionTypeEnum;
  required?: boolean;
  // Required only while another answer meets a condition; never with required
  required_when?: boolean;
  required_when_question?: string | null;
  required_when_operator?: ChecklistOperators | '';
  required_when_value?: unknown;
  order?: number;
  min_value?: string; // Number question type
  max_value?: string; // Number question type
  integer_only?: boolean; // Number question type
  // Text input / text area question type
  min_length?: string;
  max_length?: string;
  options?: string[]; // Select question type
  // Multi-select: how many options an answer chooses
  min_selections?: string;
  max_selections?: string;
  // Kept in step with options by the form, so an option keeps its key when
  // others are removed or moved. Only unsaved questions, which have no option
  // uuids yet, carry them.
  option_keys?: string[];
  guidance?: Array<{
    answer: string;
    solution: string;
  }>;
  conditions?: Array<{
    uuid?: string;
    depends_on_question: string;
    operator: ChecklistOperators;
    required_answer_value: unknown;
    // The stored condition's question, by name: it may be of a form the
    // editor does not list.
    depends_on_question_name?: string;
  }>;
  dependency_logic_operator: DependencyLogicOperatorEnum;
  review_answer_value?: string;
  // Onboarding metadata fields
  maps_to_customer_field?: string;
  intent_field?: string;
  // Likert scale question type
  likert_scale_length?: LikertScaleLength;
  likert_low_label?: string;
  likert_high_label?: string;
  likert_allow_na?: boolean;
  // Rich text question type
  rich_text_char_limit?: string;
  rich_text_toolbar_level?: RichTextToolbarLevel;
  // File / Multiple files question type
  allowed_file_types?: string[];
  allowed_mime_types?: string[];
  max_file_size_mb?: string;
  max_files_count?: string;
  min_files_count?: string;
  // Only for a question that accepts PDF files alone
  max_pdf_pages?: string;
  // A NUMBER question's answer is the sum of these questions' answers
  sum_of?: string[];
  // Repeating group: the group a question belongs to, and a group's row bounds
  parent?: string | null;
  // The section a question is shown under
  section?: string | null;
  // Heads the question's column in exports, in place of its text
  export_alias?: string;
  // The profile field the answer form fills the answer in from
  autofill_source?: AutofillSourceEnum | null;
  // The question of an earlier step's form whose answer it starts from
  prefill_from?: string | null;
  // Its answers, or those of the section's questions, stay with the call team
  hidden_from_applicant?: boolean;
  min_items?: string;
  max_items?: string;
  // Repeating group: rules across its rows, naming its questions by UUID
  column_totals?: Array<{
    question?: string;
    max?: string | number;
    exact?: boolean;
  }>;
  unique_columns?: string[];
}

export type RichTextToolbarLevel = RichTextToolbarLevelEnum;
