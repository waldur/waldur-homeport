import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Column } from '@/table/types';

import { ProjectsList, ProjectsListTable } from './ProjectsList';

const { tableProps } = vi.hoisted(() => ({ tableProps: vi.fn() }));

vi.mock('@/table/Table', () => ({
  default: (props) => {
    tableProps(props);
    return null;
  },
}));
vi.mock('waldur-table/src/useTable', () => ({ useTable: () => ({}) }));
vi.mock('waldur-table/src/useFilterValues', () => ({
  useFilterValues: () => ({}),
}));
vi.mock('react-redux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-redux')>()),
  useSelector: () => false,
}));
vi.mock('./ProjectsTableActions', () => ({ ProjectsTableActions: () => null }));

const renderedColumn = (id: string): Column =>
  tableProps.mock.lastCall[0].columns.find((column) => column.id === id);

describe('ProjectsListTable', () => {
  beforeEach(() => tableProps.mockClear());

  it('leaves the team to the list that fetches it', () => {
    render(<ProjectsListTable {...({} as any)} />);

    for (const id of ['team', 'uuid', 'customer_name', 'status']) {
      expect(renderedColumn(id)).toBeUndefined();
    }
  });
});

describe('ProjectsList', () => {
  beforeEach(() => tableProps.mockClear());

  it('asks for the team with the Team column', () => {
    render(<ProjectsList />);

    expect(renderedColumn('team').keys).toEqual(['uuid', 'team']);
  });

  it('asks an all-pages export for the field its status is read from', () => {
    render(<ProjectsList />);

    expect(renderedColumn('status').exportKeys).toEqual(['is_removed']);
  });
});
