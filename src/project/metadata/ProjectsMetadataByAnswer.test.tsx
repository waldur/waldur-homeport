import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { useCustomer } from '@/workspace/hooks';

import { ProjectsMetadataByAnswer } from './ProjectsMetadataByAnswer';

vi.mock('@/table/useTable', () => ({
  useTable: vi.fn(() => ({ fetch: vi.fn() })),
}));

vi.mock('@/table/Table', () => ({ default: vi.fn(() => null) }));

vi.mock('../ProjectsTableActions', () => ({
  ProjectsTableActions: () => null,
}));

describe('ProjectsMetadataByAnswer', () => {
  // The question-answers endpoint accepts no search parameter, so a search
  // box here could only ever be ignored.
  it('offers no search box, since it has nothing to send it to', () => {
    vi.mocked(useCustomer).mockReturnValue({
      uuid: 'c1',
      project_metadata_checklist: 'checklist-1',
    } as any);
    render(<ProjectsMetadataByAnswer portal={null} />);

    expect(vi.mocked(useTable).mock.lastCall[0].queryField).toBeUndefined();
    expect(vi.mocked(Table).mock.lastCall[0].hasQuery).toBeFalsy();
  });
});
