import { ChecklistTypeEnum } from 'waldur-js-client';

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
  resource_request: translate('Resource request form'),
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
  // Picked for a call offering, asked on each resource request.
  resource_request: true,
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
  resource_request: true,
  feedback: false,
};

export const CHECKLIST_ADMIN_TYPES = (
  Object.keys(LISTED_IN_ADMIN) as ChecklistTypeEnum[]
).filter((type) => LISTED_IN_ADMIN[type]);

/** For disabling/hiding the things for non-functional parts of the checklist management */
export const CHECKLIST_FLAGS = {
  analyticsAndReports: false,

  checklistActionChangeStatus: false,
};
