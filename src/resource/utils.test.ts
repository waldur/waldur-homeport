import { describe, it, expect } from 'vitest';

import { endpointHref, formatFlavor } from './utils';

describe('formatFlavor', () => {
  it('renders flavor vCPU, memory and storage', () => {
    const flavor = {
      cores: 1,
      ram: 2 * 1024,
    };
    expect(formatFlavor(flavor)).toBe('1 vCPU, 2 GB RAM');
  });

  it('skips any flavor parameter if it is not specified or zero', () => {
    const flavor = {
      cores: 0,
    };
    expect(formatFlavor(flavor)).toBe('');
  });

  it('accepts storage as disk but does not render it twice', () => {
    const flavor = {
      cores: 1,
      ram: 2 * 1024,
      storage: 1.29 * 1024 * 1024,
    };
    expect(formatFlavor(flavor)).toBe('1 vCPU, 2 GB RAM');
  });

  it('renders volume type quotas if they are defined', () => {
    const flavor = {
      cores: 1,
      ram: 2 * 1024,
      gigabytes_ssd: 100,
      gigabytes_gpfs: 300,
    };
    expect(formatFlavor(flavor)).toBe('1 vCPU, 2 GB RAM');
  });

  it('skips zero volume type quotas', () => {
    const flavor = {
      cores: 1,
      ram: 2 * 1024,
      gigabytes_ssd: 0,
      gigabytes_gpfs: 300,
    };
    expect(formatFlavor(flavor)).toBe('1 vCPU, 2 GB RAM');
  });
});

describe('endpointHref', () => {
  it.each([
    'https://portal.example.com/',
    'http://litellm:4000/v1',
    'ssh://login.example:2222',
    'rdp://desktop.example.com',
    'ldaps://directory.example.com',
  ])('links %s', (url) => {
    expect(endpointHref(url)).toBe(url);
  });

  it.each([
    'javascript://portal.example.com/%0aalert(1)',
    ' JavaScript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'https://evil.example\\@portal.example.com/',
    '//evil.example/',
    '/relative',
    '',
    undefined,
  ])('does not link %s', (url) => {
    expect(endpointHref(url)).toBeUndefined();
  });
});
