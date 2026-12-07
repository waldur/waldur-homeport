import { act, render } from '@testing-library/react';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { useClearOfferingDependents } from './useClearOfferingDependents';

const Switcher = ({ onReady }) => {
  onReady(useClearOfferingDependents());
  return null;
};

describe('useClearOfferingDependents', () => {
  it('forgets the resources of the tenant switched away from', () => {
    let clear;
    let values;
    render(
      <Form
        onSubmit={() => undefined}
        initialValues={{
          attributes: {
            name: 'vm-1',
            flavor: 'flavor-of-A',
            image: 'image-of-A',
            networks: [{ subnet: 'subnet-of-A' }],
            security_groups: ['sg-of-A'],
            server_group: 'group-of-A',
            system_volume_type: 'type-of-A',
            data_volume_type: 'type-of-A',
            type: 'volume-type-of-A',
          },
          plan: 'plan',
          limits: { cores: 1 },
        }}
        subscription={{ values: true }}
        render={({ values: current }) => {
          values = current;
          return <Switcher onReady={(fn) => (clear = fn)} />;
        }}
      />,
    );

    act(() => clear({ uuid: 'offering-of-B' }));

    expect(values.attributes).toEqual({ name: 'vm-1' });
    expect(values.plan).toBeUndefined();
    expect(values.limits).toBeUndefined();
  });
});
