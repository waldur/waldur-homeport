import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { FormField, FormLabel, FormText } from '../Form';

import { DurationInput, DurationUnitOption } from './DurationInput';

const UNITS: DurationUnitOption[] = [
  { unit: 'm', label: 'minutes' },
  { unit: 'h', label: 'hours' },
  { unit: 'd', label: 'days' },
];

const meta: Meta<typeof DurationInput> = {
  title: 'Forms/Number/Duration input',
  component: DurationInput,
  tags: ['autodocs'],
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component:
          'A duration as a whole number and a unit. The value is the API’s text form ("4h", `format="suffix"`, the default) or seconds (`format="seconds"`). `parseDuration` and `formatDuration` convert between the two. Unit labels and the unit list’s accessible name come from the caller.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof DurationInput>;

export const Suffix: Story = {
  render: () => {
    const [value, setValue] = useState('4h');
    return (
      <FormField controlId="story-rpo">
        <FormLabel>RPO</FormLabel>
        <DurationInput
          units={UNITS}
          unitLabel="Unit of RPO"
          value={value}
          onChange={setValue}
        />
        <FormText>Saved as {JSON.stringify(value)}</FormText>
      </FormField>
    );
  },
};

export const Seconds: Story = {
  render: () => {
    const [value, setValue] = useState<number | null>(5400);
    return (
      <FormField controlId="story-rto">
        <FormLabel>RTO</FormLabel>
        <DurationInput
          format="seconds"
          units={UNITS}
          unitLabel="Unit of RTO"
          value={value}
          onChange={setValue}
        />
        <FormText>Saved as {String(value)} seconds</FormText>
      </FormField>
    );
  },
};

export const Invalid: Story = {
  render: () => (
    <FormField controlId="story-invalid">
      <FormLabel>RPO</FormLabel>
      <DurationInput
        units={UNITS}
        unitLabel="Unit of RPO"
        value=""
        onChange={() => undefined}
        invalid
      />
    </FormField>
  ),
};
