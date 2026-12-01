import { ArrowLeftIcon, ArrowRightIcon } from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { BusyIndicator } from '../BusyIndicator';
import { BaseButton } from '../Button';

import { StickyActionBar } from './StickyActionBar';

const meta: Meta<typeof StickyActionBar> = {
  title: 'Navigation/StickyActionBar',
  component: StickyActionBar,
  tags: ['autodocs'],
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component:
          'Actions stuck to the bottom of a scrolling page under a long form or plan: `start`, `status` (takes the free space) and `actions`, on a card surface with a top rule; the row wraps on a narrow screen.',
      },
    },
  },
  render: (args) => (
    // A page: the scrolling area right of the sidebar, with the page's side
    // padding, which the bar stretches over.
    <div className="h-80 overflow-auto bg-page px-[15px] lg:px-[32px]">
      <div className="flex flex-col gap-3 py-4">
        {Array.from({ length: 12 }, (_, index) => (
          <p key={index} className="m-0 text-sm text-secondary">
            Line {index + 1} of the page’s content.
          </p>
        ))}
      </div>
      <StickyActionBar {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof StickyActionBar>;

export const Wizard: Story = {
  args: {
    start: (
      <BaseButton
        variant="tertiary"
        label="Back"
        iconNode={<ArrowLeftIcon weight="bold" />}
      />
    ),
    status: 'Step 2 of 4 — Resources',
    actions: (
      <BaseButton
        variant="primary"
        label="Continue"
        iconNode={<ArrowRightIcon weight="bold" />}
        iconRight
      />
    ),
  },
};

export const Summary: Story = {
  args: {
    start: (
      // As a total elsewhere: the label regular, the amount medium.
      <span className="text-sm text-primary">
        Scenario (3 changes):{' '}
        <span className="font-medium">−€1,592.00 / month</span>
      </span>
    ),
    status: <BusyIndicator active label="Recalculating…" />,
    actions: (
      <>
        <BaseButton variant="tertiary" label="Clear" />
        <BaseButton variant="primary" label="Review" />
      </>
    ),
  },
};
