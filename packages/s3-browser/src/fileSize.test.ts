import { describe, expect, it } from 'vitest';

import { formatFileSize } from './fileSize';

describe('formatFileSize', () => {
  it('shows a size in the largest readable unit', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(5 * 1024 ** 3)).toBe('5 GB');
  });

  it('shows no limit (-1) as infinity', () => {
    expect(formatFileSize(-1)).toBe('∞');
  });

  it('has nothing to show for no size', () => {
    expect(formatFileSize(null)).toBeNull();
    expect(formatFileSize(undefined)).toBeNull();
  });
});
