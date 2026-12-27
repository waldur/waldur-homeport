import { describe, expect, it } from 'vitest';
import { WorkflowChanges, WorkflowFieldChange } from 'waldur-js-client';

import {
  hasChanges,
  hasNewerTemplate,
  splitTemplateChanges,
} from './templateChanges';

const field = (
  name: string,
  kind: WorkflowFieldChange['kind'] = 'behaviour',
): WorkflowFieldChange => ({
  field: name,
  kind,
  old: null,
  new: null,
  added: [],
  removed: [],
});

const changes = (part: Partial<WorkflowChanges>): WorkflowChanges => ({
  steps: [],
  call: [],
  proposal_roles: [],
  panels: [],
  forms: [],
  summary: { behaviour: 9, cosmetic: 9 },
  ...part,
});

const entity = (key: string, kind: WorkflowFieldChange['kind']) => ({
  key,
  name: key,
  old_name: null,
  change: 'changed' as const,
  kind,
  moved: false,
  fields: [],
});

describe('splitTemplateChanges', () => {
  it("does not count the call's own name and description", () => {
    const { workflow, settings } = splitTemplateChanges(
      changes({
        call: [
          field('name', 'cosmetic'),
          field('description', 'cosmetic'),
          field('external_url', 'cosmetic'),
          field('reference_code'),
        ],
      }),
    );
    expect(hasChanges(workflow)).toBe(false);
    expect(hasChanges(settings)).toBe(false);
  });

  it('counts the workflow apart from the settings and panels', () => {
    const { workflow, settings } = splitTemplateChanges(
      changes({
        steps: [entity('check', 'behaviour'), entity('review', 'cosmetic')],
        forms: [entity('Report', 'behaviour')],
        call: [field('name', 'cosmetic'), field('target_decision_days')],
        panels: [entity('Physics', 'cosmetic')],
      }),
    );
    expect(workflow.summary).toEqual({ behaviour: 2, cosmetic: 1 });
    expect(workflow.call).toEqual([]);
    expect(settings.summary).toEqual({ behaviour: 1, cosmetic: 1 });
    expect(settings.call.map((change) => change.field)).toEqual([
      'target_decision_days',
    ]);
  });

  it("counts a step's own mail wording as workflow, the call's as a setting", () => {
    const { workflow, settings } = splitTemplateChanges(
      changes({
        call: [
          field('notification_overrides.step_event//check', 'cosmetic'),
          field(
            'notification_overrides.step_event/due/check.subject',
            'cosmetic',
          ),
          field('notification_overrides.step_event/due.subject', 'cosmetic'),
          field('notification_overrides.decision/', 'cosmetic'),
          field('notification_settings.decision'),
        ],
      }),
    );
    expect(workflow.call.map((change) => change.field)).toEqual([
      'notification_overrides.step_event//check',
      'notification_overrides.step_event/due/check.subject',
    ]);
    expect(workflow.summary).toEqual({ behaviour: 0, cosmetic: 2 });
    expect(settings.call.map((change) => change.field)).toEqual([
      'notification_overrides.step_event/due.subject',
      'notification_overrides.decision/',
      'notification_settings.decision',
    ]);
  });
});

describe('hasNewerTemplate', () => {
  it('compares the version the call has with the latest', () => {
    const call = (template_version, template_latest_version) =>
      hasNewerTemplate({ template_version, template_latest_version });
    expect(call(1, 2)).toBe(true);
    expect(call(2, 2)).toBe(false);
    // Deleted since, or never had one.
    expect(call(1, null)).toBe(false);
    expect(call(null, null)).toBe(false);
  });
});
