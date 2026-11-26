import { describe, expect, it } from 'vitest';

import {
  exportComponentRow,
  exportDependencyRow,
  exportOperationRow,
  exportPackageRow,
  getComponentExportFields,
  getDependencyExportFields,
  getOperationExportFields,
  getPackageExportFields,
} from './exports';

describe('infosystem table exports', () => {
  it('writes a component as plain values, one per field', () => {
    const row = exportComponentRow({
      name: 'is-db',
      role: 'database',
      kind: 'bound',
      selector: { type: 'resource', name_glob: 'is-db-*' },
      expected_min: 1,
      expected_max: 2,
      live_bindings_count: 1,
      description: 'Main database',
    } as any);
    expect(row).toEqual([
      'is-db',
      'Database',
      'Bound',
      'Name: is-db-*',
      '1–2',
      '1',
      'Yes',
      'Main database',
    ]);
    expect(row).toHaveLength(getComponentExportFields().length);
  });

  it('writes a connection, an operation and a package', () => {
    expect(
      exportDependencyRow({
        from_component_name: 'web',
        to_component_name: 'app',
        port: 8080,
        protocol: 'tcp',
        type: 'depends_on',
        criticality: 'soft',
        confirmed: false,
      } as any),
    ).toEqual([
      'web',
      'app',
      '8080',
      'tcp',
      'Depends on',
      'Soft',
      'Suggestion',
    ]);
    expect(getDependencyExportFields()).toHaveLength(7);
    const operation = exportOperationRow({
      operation: 'backup',
      state: 'COMPLETED',
      stage: 'upload',
      progress_percent: 100,
      executor: 'agent',
      requested_by_name: 'Owner',
      created: '2026-11-25T01:00:00Z',
      finished_at: '2026-11-25T01:30:00Z',
      timing: { elapsed_seconds: 1800 },
    } as any);
    expect(operation).toEqual([
      'Backup',
      'Completed',
      'Upload',
      '100',
      'Agent',
      'Owner',
      '2026-11-25T01:00:00Z',
      '2026-11-25T01:30:00Z',
      '1800',
    ]);
    expect(getOperationExportFields()).toHaveLength(operation.length);
    const pkg = exportPackageRow({
      revision: 'r-1',
      size_bytes: 2048,
      artifacts_count: 3,
      store_name: null,
      created: '2026-11-25T01:30:00Z',
      index_checksum: 'abc',
    } as any);
    expect(pkg).toEqual([
      'r-1',
      '2048',
      '3',
      '',
      '2026-11-25T01:30:00Z',
      'abc',
    ]);
    expect(getPackageExportFields()).toHaveLength(pkg.length);
  });
});
