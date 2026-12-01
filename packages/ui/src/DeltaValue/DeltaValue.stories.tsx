import type { Meta, StoryObj } from '@storybook/react-vite';

import { ChangeValue, DeltaValue } from './DeltaValue';

const euro = (abs: number) =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' }).format(
    abs,
  );

const meta: Meta<typeof DeltaValue> = {
  title: 'Data Display/DeltaValue',
  component: DeltaValue,
  tags: ['autodocs'],
  args: { value: 203, format: euro },
  argTypes: {
    as: { control: 'inline-radio', options: ['text', 'badge'] },
  },
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component:
          'A signed difference ("+€203.00", "−€1,202.64" with a real minus sign, no sign for none). Green for a good change, red for a bad one, neutral for none; `invert` when higher is worse (a cost). `ChangeValue` shows a value changing, "from → to", with an optional delta after it.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof DeltaValue>;

export const Rise: Story = {};

export const Fall: Story = { args: { value: -1202.64 } };

export const CostRise: Story = { args: { invert: true } };

export const Zero: Story = { args: { value: 0 } };

export const AsBadge: Story = { args: { as: 'badge', value: -12 } };

export const Change: StoryObj<typeof ChangeValue> = {
  render: () => (
    <ChangeValue
      from={euro(120)}
      to={euro(323)}
      arrowLabel="to"
      delta={<DeltaValue value={203} format={euro} invert />}
    />
  ),
};
