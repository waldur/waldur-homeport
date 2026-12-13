import { FC } from 'react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { getGrantReasonColumn, grantReasonPayload } from './grantReason';

describe('grantReasonPayload', () => {
  it('sends a trimmed reason', () => {
    expect(grantReasonPayload('  Contract A-1 ')).toEqual({
      reason: 'Contract A-1',
    });
  });

  it('leaves out an empty or blank reason', () => {
    expect(grantReasonPayload(undefined)).toEqual({});
    expect(grantReasonPayload('   ')).toEqual({});
  });
});

describe('getGrantReasonColumn', () => {
  const column = getGrantReasonColumn<{ grant_reason?: string | null }>();

  it('asks for the grant_reason field and renders it', () => {
    expect(column.keys).toEqual(['grant_reason']);
    const Cell = column.render as FC<{ row }>;
    const { container } = renderWithProviders(
      <Cell row={{ grant_reason: 'Contract A-1' }} />,
    );
    expect(container).toHaveTextContent('Contract A-1');
  });

  it('exports an empty reason as an empty cell', () => {
    expect((column.export as (row) => string)({ grant_reason: null })).toBe('');
  });
});
