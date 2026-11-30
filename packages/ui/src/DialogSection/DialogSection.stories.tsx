import type { Meta, StoryObj } from '@storybook/react-vite';

import { BaseButton } from '../Button';

import { DialogSection } from './DialogSection';

const meta: Meta<typeof DialogSection> = {
  title: 'Data Display/DialogSection',
  component: DialogSection,
  tags: ['autodocs'],
  args: {
    title: 'Findings',
    children: (
      <p className="m-0 text-sm text-primary">
        The section’s content: a table, a list, a chart.
      </p>
    ),
  },
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component:
          'One titled section of a dialog’s (or a panel’s) body: heading with an optional count badge and actions, a description, the content and an optional bordered aside. The `<section>` is labelled by its heading. `h3` by default, under the dialog’s own title.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof DialogSection>;

export const Basic: Story = {};

export const WithCount: Story = { args: { count: 3 } };

export const Full: Story = {
  args: {
    title: 'Availability',
    count: 2,
    description:
      'The share of a month the system is up, from the promises of its components.',
    actions: <BaseButton size="sm" variant="tertiary" label="Edit" />,
    asideTitle: 'This system',
    aside: (
      <span className="text-sm text-primary">99.95% × 99.9% = 99.85%</span>
    ),
  },
};

export const Stacked: Story = {
  render: () => (
    <div className="flex max-w-xl flex-col gap-6">
      <DialogSection title="Plan" count={4}>
        <p className="m-0 text-sm">Four steps.</p>
      </DialogSection>
      <DialogSection title="Target fit" count={0}>
        <p className="m-0 text-sm">Nothing to report.</p>
      </DialogSection>
    </div>
  ),
};
