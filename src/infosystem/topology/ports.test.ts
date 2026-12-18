import { describe, expect, it } from 'vitest';

import { isValidPort, parsePort } from './ports';

describe('ports', () => {
  it('reads an empty field as no port', () => {
    expect(parsePort('')).toBeNull();
    expect(parsePort('5432')).toBe(5432);
  });

  it('takes no port or 1 to 65535, whole', () => {
    expect(isValidPort(null)).toBe(true);
    expect(isValidPort(443)).toBe(true);
    expect(isValidPort(0)).toBe(false);
    expect(isValidPort(65536)).toBe(false);
    expect(isValidPort(80.5)).toBe(false);
  });
});
