import { describe, expect, it } from 'vitest';

import { isPdfOnly } from './pdfOnly';

describe('isPdfOnly', () => {
  it('takes a question restricted to PDF by extension or MIME type', () => {
    expect(isPdfOnly(['.pdf'], [])).toBe(true);
    expect(isPdfOnly(['.PDF'], undefined)).toBe(true);
    expect(isPdfOnly([], ['application/pdf'])).toBe(true);
    expect(isPdfOnly(['.pdf'], ['application/pdf'])).toBe(true);
  });

  it('refuses a question that accepts anything else, or anything at all', () => {
    expect(isPdfOnly([], [])).toBe(false);
    expect(isPdfOnly(undefined, null)).toBe(false);
    expect(isPdfOnly(['.pdf', '.docx'], [])).toBe(false);
    expect(isPdfOnly(['.pdf'], ['application/*'])).toBe(false);
    expect(isPdfOnly([], ['application/pdf', 'image/png'])).toBe(false);
  });
});
