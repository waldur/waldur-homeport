import {
  ChecklistOperators,
  ChecklistTypeEnum,
  QuestionTypeEnum,
} from 'waldur-js-client';

import { translate } from '@/i18n';

// Keyed by every type the API has, so a type it adds fails to compile until it
// is named here, rather than showing as a dash in the checklist list.
const CHECKLIST_TYPE_LABELS: Record<ChecklistTypeEnum, string> = {
  project_compliance: translate('Project compliance'),
  offering_compliance: translate('Offering compliance'),
  proposal_compliance: translate('Proposal compliance'),
  workflow_step: translate('Workflow step form'),
  project_metadata: translate('Project metadata'),
  onboarding_customer: translate('Onboarding customer data'),
  onboarding_intent: translate('Onboarding intent data'),
  feedback: translate('Feedback survey'),
};

export const checklistTypeOptions: Array<{ label; value: ChecklistTypeEnum }> =
  (Object.keys(CHECKLIST_TYPE_LABELS) as ChecklistTypeEnum[]).map((value) => ({
    label: CHECKLIST_TYPE_LABELS[value],
    value,
  }));

export const getChecklistTypeLabel = (type?: ChecklistTypeEnum | null) =>
  type ? CHECKLIST_TYPE_LABELS[type] : undefined;

// The types a new checklist can take in the admin. Feedback checklists belong
// to their survey and are authored through it. Nothing in Waldur reads a
// project compliance checklist, so a new one would reach nobody; existing
// ones keep their name and stay editable. Workflow step forms are made here
// and then picked in a call's step settings, which cannot create one.
const CREATED_IN_ADMIN: Record<ChecklistTypeEnum, boolean> = {
  project_compliance: false,
  offering_compliance: true,
  proposal_compliance: true,
  workflow_step: true,
  project_metadata: true,
  onboarding_customer: true,
  onboarding_intent: true,
  feedback: false,
};

export const checklistAdminTypeOptions = checklistTypeOptions.filter(
  (opt) => CREATED_IN_ADMIN[opt.value],
);

// Keyed by every type, so a type the API adds fails to compile until it is
// placed here, rather than silently missing from the admin.
const LISTED_IN_ADMIN: Record<ChecklistTypeEnum, boolean> = {
  project_compliance: true,
  proposal_compliance: true,
  offering_compliance: true,
  project_metadata: true,
  onboarding_customer: true,
  onboarding_intent: true,
  workflow_step: true,
  feedback: false,
};

export const CHECKLIST_ADMIN_TYPES = (
  Object.keys(LISTED_IN_ADMIN) as ChecklistTypeEnum[]
).filter((type) => LISTED_IN_ADMIN[type]);

// The types calls use as forms: only these may belong to an organization,
// which limits them to that organization's own calls.
const CALL_FORM_CHECKLIST_TYPES: ChecklistTypeEnum[] = [
  'proposal_compliance',
  'workflow_step',
];

export const isCallFormChecklistType = (type?: ChecklistTypeEnum | null) =>
  !!type && CALL_FORM_CHECKLIST_TYPES.includes(type);

// Keyed by every type the API has, so a type it adds fails to compile until it
// is named here and can be chosen for a question.
const QUESTION_TYPE_LABELS: Record<QuestionTypeEnum, string> = {
  text_input: translate('Text input'),
  text_area: translate('Text area'),
  number: translate('Number'),
  boolean: translate('Boolean'),
  single_select: translate('Single select'),
  multi_select: translate('Multi select'),
  date: translate('Date'),
  datetime: translate('Date and time'),
  file: translate('File'),
  multiple_files: translate('Multiple files'),
  email: translate('Email'),
  phone_number: translate('Phone number'),
  url: translate('URL'),
  year: translate('Year'),
  country: translate('Country'),
  rating: translate('Rating'),
  likert: translate('Likert scale'),
  rich_text: translate('Rich text'),
  repeating_group: translate('Repeating group'),
  title: translate('Title'),
  instructions: translate('Instructions'),
  section: translate('Section'),
};

export const questionTypeOptions: Array<{ label; value: QuestionTypeEnum }> = (
  Object.keys(QUESTION_TYPE_LABELS) as QuestionTypeEnum[]
).map((value) => ({ label: QUESTION_TYPE_LABELS[value], value }));

// Shown in a form but never answered: their text is the question's
// description. The server keeps them from being required or depended on.
const DISPLAY_ONLY_QUESTION_TYPES: QuestionTypeEnum[] = [
  'title',
  'instructions',
  'section',
];

export const isDisplayOnlyQuestionType = (questionType?: string | null) =>
  DISPLAY_ONLY_QUESTION_TYPES.includes(questionType as QuestionTypeEnum);

// The types a question inside a repeating group may take: a plain value per
// row, as the server allows.
export const REPEATING_GROUP_CHILD_TYPES: QuestionTypeEnum[] = [
  'boolean',
  'single_select',
  'multi_select',
  'text_input',
  'text_area',
  'number',
  'date',
  'phone_number',
  'year',
  'email',
  'url',
  'country',
  'datetime',
  'rich_text',
];

export const questionConditionOperatorOptions: Array<{
  label;
  value: ChecklistOperators;
  compatible: QuestionTypeEnum[] | 'all';
}> = [
  {
    label: translate('Exact match'),
    value: 'equals',
    compatible: ['boolean', 'date', 'number', 'likert'],
  },
  {
    label: translate('Not equal to'),
    value: 'not_equals',
    compatible: ['boolean', 'date', 'number', 'likert'],
  },
  {
    label: translate('Text contains substring'),
    value: 'contains',
    compatible: ['text_input', 'text_area'],
  },
  {
    label: translate('Value exists in list'),
    value: 'in',
    compatible: ['single_select', 'multi_select'],
  },
  {
    label: translate('Value does not exist in list'),
    value: 'not_in',
    compatible: ['single_select', 'multi_select'],
  },
  {
    label: translate('Has any answer'),
    value: 'not_empty',
    compatible: 'all',
  },
];

/** For disabling/hiding the things for non-functional parts of the checklist management */
export const CHECKLIST_FLAGS = {
  analyticsAndReports: false,

  checklistActionChangeStatus: false,

  questionFormUserGuidance: false,
  questionFormVisibility: true,
  questionFormTriggers: false,
};

// The question helpers the shared question field uses live with it.
export {
  isAnswerCountMet,
  isQuestionFileType,
  isQuestionSelectType,
  RANGE_QUESTION_TYPES,
  useQuestionNumberValidator,
} from 'waldur-projects';
