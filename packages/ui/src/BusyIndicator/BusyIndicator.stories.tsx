import type { Meta, StoryObj } from '@storybook/react-vite';

import { BusyIndicator } from './BusyIndicator';

const meta: Meta<typeof BusyIndicator> = {
  title: 'Feedback/BusyIndicator',
  component: BusyIndicator,
  tags: ['autodocs'],
  args: { active: true, label: 'Recalculating…' },
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component:
          'A spinner and a short label while background work runs, announced politely. `reserveSpace` keeps its space while idle so the row does not shift.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof BusyIndicator>;

export const Active: Story = {};

export const IdleReserved: Story = {
  render: (args) => (
    <div className="flex items-center gap-3 text-sm">
      <span>Scenario: 3 changes</span>
      <BusyIndicator {...args} />
      <span>(the indicator keeps its space)</span>
    </div>
  ),
  args: { active: false, reserveSpace: true },
};
