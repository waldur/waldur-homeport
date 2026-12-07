import { describe, expect, it } from 'vitest';

import { getOptionSteps } from './optionSteps';

const step: any = {
  id: 'step-additional-configuration',
  label: 'Additional configuration',
  required: false,
  component: () => null,
};

const none = new Set<string>();

describe('getOptionSteps', () => {
  it('requires the one Main step while it holds a required input', () => {
    const [main] = getOptionSteps(
      step,
      {
        order: ['name', 'size', 'note'],
        options: {
          name: { type: 'string', label: 'Name', required: true },
          size: { type: 'integer', label: 'Size', required: true },
          note: { type: 'string', label: 'Note' },
        },
      } as any,
      none,
    );
    expect(main).toMatchObject({
      id: 'step-additional-configuration',
      fields: ['attributes.name', 'attributes.size', 'attributes.note'],
      required: true,
      requiredFields: ['attributes.name', 'attributes.size'],
    });
  });

  it('leaves a step of optional inputs to be completed by being seen', () => {
    const [main] = getOptionSteps(
      step,
      {
        order: ['note'],
        options: { note: { type: 'string', label: 'Note' } },
      } as any,
      none,
    );
    expect(main).toMatchObject({ required: false, requiredFields: [] });
  });

  it('requires each group step only for its own required inputs', () => {
    const steps = getOptionSteps(
      step,
      {
        order: ['name', 'subnet', 'vpn'],
        options: {
          name: { type: 'string', label: 'Name' },
          subnet: {
            type: 'string',
            label: 'Subnet',
            group: 'networking',
            required: true,
          },
          vpn: { type: 'boolean', label: 'VPN', group: 'networking' },
        },
      } as any,
      none,
    );
    expect(
      steps.map(({ id, required, requiredFields }) => ({
        id,
        required,
        requiredFields,
      })),
    ).toEqual([
      {
        id: 'step-additional-configuration',
        required: false,
        requiredFields: [],
      },
      {
        id: 'step-options-networking',
        required: true,
        requiredFields: ['attributes.subnet'],
      },
    ]);
  });

  it('does not wait on inputs the form asks no value for', () => {
    const [main] = getOptionSteps(
      step,
      {
        order: ['backups', 'account', 'agree', 'token'],
        options: {
          backups: { type: 'boolean', label: 'Backups' },
          // Hidden by its rule: it has no value and is never required.
          account: {
            type: 'string',
            label: 'Account',
            required: true,
            visible_if: { field: 'backups', values: [true] },
          },
          // An unchecked switch is an answer.
          agree: { type: 'boolean', label: 'Agree', required: true },
          // Set by the provider, not the customer.
          token: {
            type: 'secret',
            label: 'Token',
            required: true,
            default_configs: { secret_source: 'provider' },
          },
        },
      } as any,
      new Set(['account']),
    );
    expect(main).toMatchObject({ required: false, requiredFields: [] });
  });

  it('gives no step to a group whose inputs are all hidden', () => {
    const steps = getOptionSteps(
      step,
      {
        order: ['name', 'subnet'],
        options: {
          name: { type: 'string', label: 'Name' },
          subnet: {
            type: 'string',
            label: 'Subnet',
            group: 'networking',
            required: true,
          },
        },
      } as any,
      new Set(['subnet']),
    );
    expect(steps.map(({ id }) => id)).toEqual([
      'step-additional-configuration',
    ]);
  });
});
