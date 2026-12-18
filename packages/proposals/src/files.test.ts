import { describe, expect, it } from 'vitest';

import { documentDisplayName } from './files';

describe('documentDisplayName', () => {
  it('drops the path storage keeps the file under', () => {
    expect(documentDisplayName('proposal_documents/abc/plan.pdf')).toBe(
      'plan.pdf',
    );
  });

  it('drops the suffix storage adds to a name that was taken', () => {
    expect(documentDisplayName('docs/work_plan_Ab3dE9x.pdf')).toBe(
      'work_plan.pdf',
    );
  });

  it('keeps an underscore that is part of the name', () => {
    expect(documentDisplayName('docs/work_plan.pdf')).toBe('work_plan.pdf');
    expect(documentDisplayName('budget_2027_final.xlsx')).toBe(
      'budget_2027_final.xlsx',
    );
  });

  it('keeps a seven-letter word at the end of the name', () => {
    for (const name of [
      'work_package.pdf',
      'project_summary.pdf',
      'cv_english.pdf',
      'cv_English.pdf',
      'plan_revised.pdf',
    ]) {
      expect(documentDisplayName(`docs/${name}`)).toBe(name);
    }
  });

  it('drops a suffix of lowercase letters and digits', () => {
    expect(documentDisplayName('docs/plan_k3x9q2m.pdf')).toBe('plan.pdf');
  });
});
