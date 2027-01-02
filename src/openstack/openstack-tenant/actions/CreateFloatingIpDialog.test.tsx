import { describe, expect, it } from 'vitest';

import {
  isNeutronDnsDomain,
  toFloatingIpRequest,
} from './CreateFloatingIpDialog';

describe('toFloatingIpRequest', () => {
  it('is empty without a router or DNS name', () => {
    expect(toFloatingIpRequest({})).toEqual({});
  });

  it('sends the router URL', () => {
    expect(toFloatingIpRequest({ router: { url: 'router-url' } })).toEqual({
      router: 'router-url',
    });
  });

  it('publishes the DNS name in the chosen zone', () => {
    expect(
      toFloatingIpRequest({
        dns_zone: { name: 'apps.example.org.' },
        dns_name: 'app1',
      }),
    ).toEqual({ dns_name: 'app1', dns_domain: 'apps.example.org.' });
  });

  it('sends no DNS attributes for a zone without a name', () => {
    expect(
      toFloatingIpRequest({ dns_zone: { name: 'apps.example.org.' } }),
    ).toEqual({});
  });
});

describe('isNeutronDnsDomain', () => {
  it('accepts a zone of letters, digits and hyphens', () => {
    expect(isNeutronDnsDomain('apps-1.example.org.')).toBe(true);
  });

  it('leaves out a zone with an underscore', () => {
    expect(isNeutronDnsDomain('_under.example.org.')).toBe(false);
  });

  it('leaves out a zone with an all-digit top-level label', () => {
    expect(isNeutronDnsDomain('example.123.')).toBe(false);
  });

  it('leaves out an empty name', () => {
    expect(isNeutronDnsDomain('')).toBe(false);
  });
});
