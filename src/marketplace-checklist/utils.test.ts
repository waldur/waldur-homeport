import { describe, expect, it } from 'vitest';

import { checklistAdminTypeOptions, getChecklistTypeLabel } from './utils';

describe('type lists', () => {
  it('names a workflow step form', () => {
    expect(getChecklistTypeLabel('workflow_step')).toBe('Workflow step form');
  });

  it('still names a project compliance checklist', () => {
    expect(getChecklistTypeLabel('project_compliance')).toBe(
      'Project compliance',
    );
  });

  it('creates step forms in the admin, but neither project compliance nor feedback', () => {
    const offered = checklistAdminTypeOptions.map((option) => option.value);

    expect(offered).toContain('workflow_step');
    expect(offered).not.toContain('project_compliance');
    expect(offered).not.toContain('feedback');
  });
});
