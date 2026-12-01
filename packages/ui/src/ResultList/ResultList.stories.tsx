import type { Meta, StoryObj } from '@storybook/react-vite';

import { ResultList } from './ResultList';

const meta: Meta<typeof ResultList> = {
  title: 'Feedback/ResultList',
  component: ResultList,
  tags: ['autodocs'],
  args: {
    statusLabels: { done: 'Saved', skipped: 'Skipped', failed: 'Failed' },
    items: [
      { key: 'web', label: 'Component: web', status: 'done' },
      { key: 'db', label: 'Component: db', status: 'done' },
      {
        key: 'cache',
        label: 'Component: cache',
        status: 'skipped',
        detail: 'Not saved: one of its components is missing.',
      },
      {
        key: 'dep',
        label: 'Dependency: web → db',
        status: 'failed',
        detail: 'Not bound: db-replica',
      },
    ],
  },
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component:
          'What a batch did, item by item: done, skipped or failed, each with an optional detail. The icons’ meaning is in screen-reader text from `statusLabels`.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof ResultList>;

export const Mixed: Story = {};
