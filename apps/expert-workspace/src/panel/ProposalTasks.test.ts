import { describe, expect, it } from 'vitest';
import type { MyTask } from 'waldur-js-client';

import { reportTasksByProposal } from './ProposalTasks';

const task = (extra: Partial<MyTask>) =>
  ({ key: 'k', needed: 'contribute', ...extra }) as MyTask;

describe('reportTasksByProposal', () => {
  it('files each report under its proposal, whatever the UUID’s dashes', () => {
    const tasks = reportTasksByProposal([
      task({ key: 'a', proposal_uuid: 'AB-CD' }),
      task({ key: 'b', proposal_uuid: 'abcd' }),
      task({ key: 'c', proposal_uuid: 'ef' }),
    ]);
    expect(tasks.get('abcd').map((item) => item.key)).toEqual(['a', 'b']);
    expect(tasks.get('ef').map((item) => item.key)).toEqual(['c']);
    expect(tasks.get('none')).toEqual([]);
  });

  it('leaves out what is not the expert’s report to write', () => {
    const tasks = reportTasksByProposal([
      task({ key: 'coi', needed: 'confirm_no_coi', proposal_uuid: 'p' }),
      task({ key: 'team', view: 'call_team', proposal_uuid: 'p' }),
      task({ key: 'nowhere', proposal_uuid: null }),
      task({ key: 'mine', proposal_uuid: 'p' }),
    ]);
    expect(tasks.get('p').map((item) => item.key)).toEqual(['mine']);
  });
});
