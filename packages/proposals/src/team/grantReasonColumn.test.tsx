import { renderWithProviders } from '@/test/harness';
import { FC } from 'react';
import { describe, expect, it } from 'vitest';

import { getGrantReasonColumn } from './grantReasonColumn';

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
