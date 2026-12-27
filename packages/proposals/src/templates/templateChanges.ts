import {
  ProtectedCall as Call,
  WorkflowChanges,
  WorkflowFieldChange,
} from 'waldur-js-client';

import { isStepWording } from '../workflow-check/WorkflowDiffView';

/** Whether the template has changed since the call was given it. */
export const hasNewerTemplate = (
  call: Pick<Call, 'template_version' | 'template_latest_version'>,
) =>
  call.template_latest_version != null &&
  call.template_version != null &&
  call.template_latest_version > call.template_version;

/** What every call has of its own; a template's say nothing about them. As
 * the backend leaves out when it applies a template. */
const OWN_FIELDS = ['name', 'description', 'external_url', 'reference_code'];

const count = (
  kind: WorkflowFieldChange['kind'],
  {
    steps,
    call,
    proposal_roles,
    panels,
    forms,
  }: Omit<WorkflowChanges, 'summary'>,
) =>
  [...steps, ...call, ...proposal_roles, ...panels, ...forms].filter(
    (change) => change.kind === kind,
  ).length;

const NONE = { steps: [], call: [], proposal_roles: [], panels: [], forms: [] };

const withSummary = (
  changes: Omit<WorkflowChanges, 'summary'>,
): WorkflowChanges => ({
  ...changes,
  summary: {
    behaviour: count('behaviour', changes),
    cosmetic: count('cosmetic', changes),
  },
});

/**
 * The changes of a call from its template in two parts: its workflow, which
 * applying a template replaces, and its settings and panels, which stay. A
 * step's own mail wording comes with the call's settings but is replaced with
 * the step. The call's own name and description are no change.
 */
export const splitTemplateChanges = (changes: WorkflowChanges) => ({
  workflow: withSummary({
    ...NONE,
    steps: changes.steps,
    call: changes.call.filter(isStepWording),
    proposal_roles: changes.proposal_roles,
    forms: changes.forms,
  }),
  settings: withSummary({
    ...NONE,
    call: changes.call.filter(
      (change) => !OWN_FIELDS.includes(change.field) && !isStepWording(change),
    ),
    panels: changes.panels,
  }),
});

export const hasChanges = ({ summary }: WorkflowChanges) =>
  Boolean(summary.behaviour || summary.cosmetic);
