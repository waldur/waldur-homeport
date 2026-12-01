import type { Meta, StoryObj } from '@storybook/react-vite';

import { Progress, type ProgressSize, type ProgressVariant } from './Progress';

const VARIANTS: ProgressVariant[] = [
  'primary',
  'success',
  'warning',
  'danger',
  'info',
  'neutral',
  'purple',
  'blue',
  'indigo',
  'moss',
  'pink',
  'teal',
  'orange',
  'rose',
];
const SIZES: ProgressSize[] = ['xs', 'sm', 'md', 'lg'];

const meta: Meta<typeof Progress> = {
  title: 'Data Display/Progress',
  component: Progress,
  parameters: {
    docs: {
      description: {
        component:
          'A meter for a known value, stacked segments or an unknown amount. The track is always neutral and `variant` colours the fill (same colours as `Badge` solid). Heights are fixed by `size`: `xs` 4px, `sm` 6px, `md` 8px (default), `lg` 24px.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof Progress>;

export const Default: Story = {
  render: () => (
    <div className="p-5 max-w-md">
      <Progress value={40} label="Usage" />
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="p-5 max-w-md flex flex-col gap-3">
      {SIZES.map((size) => (
        <div key={size} className="flex items-center gap-3">
          <span className="w-8 text-sm">{size}</span>
          <Progress size={size} value={60} label={size} />
        </div>
      ))}
    </div>
  ),
};

export const Variants: Story = {
  render: () => (
    <div className="p-5 max-w-md flex flex-col gap-2.5">
      {VARIANTS.map((variant) => (
        <div key={variant} className="flex items-center gap-3">
          <span className="w-16 text-sm">{variant}</span>
          <Progress variant={variant} value={65} label={variant} />
        </div>
      ))}
    </div>
  ),
};

export const Empty: Story = {
  render: () => (
    <div className="p-5 max-w-md">
      <Progress value={0} variant="danger" label="Empty" />
    </div>
  ),
};

export const Stacked: Story = {
  render: () => (
    <div className="p-5 max-w-md flex flex-col gap-3">
      <Progress
        size="lg"
        label="Policy thresholds"
        segments={[
          { value: 50, variant: 'success', label: 'Normal' },
          { value: 30, variant: 'warning', label: 'Notification' },
          { value: 20, variant: 'danger', label: 'Grace' },
        ]}
      />
      <Progress
        label="Resources by state"
        segments={[
          { value: 8, variant: 'primary' },
          { value: 3, variant: 'warning' },
        ]}
        max={20}
      />
    </div>
  ),
};

export const Indeterminate: Story = {
  render: () => (
    <div className="p-5 max-w-md">
      <Progress indeterminate label="Uploading" />
    </div>
  ),
};

/**
 * `showValue` prints the filled share in the user's locale, `inline` after
 * the bar or `below` it; `caption` adds muted text underneath.
 */
export const WithValue: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-6 p-5">
      <Progress value={42} label="Replication" showValue="inline" />
      <Progress
        value={42}
        label="Replication"
        showValue="inline"
        caption="Copying disk 2 of 5"
      />
      <Progress value={73.5} label="Quota" showValue="below" />
      <Progress
        value={18}
        label="Efficiency"
        variant="warning"
        size="sm"
        showValue="inline"
        formatValue={(percent) => `${Math.round(percent)}% of allocation`}
      />
    </div>
  ),
};
