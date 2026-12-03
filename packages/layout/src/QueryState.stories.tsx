import type { Meta, StoryObj } from '@storybook/react-vite';
import { NoResult } from 'waldur-ui';

import { QueryState } from './QueryState';

const query = (isLoading: boolean, isError: boolean) => ({
  isLoading,
  isError,
  refetch: () => undefined,
});

const meta: Meta<typeof QueryState> = {
  title: 'Layout/QueryState',
  component: QueryState,
  args: {
    query: query(false, false),
    errorTitle: 'Could not load your projects',
    empty: (
      <NoResult
        title="You are not in any project yet"
        message="Ask your organisation to add you to one."
        noAction
      />
    ),
    children: <p>The page’s content.</p>,
  },
  parameters: {
    docs: {
      description: {
        component:
          'What a page, or part of one, shows while its query loads, when it fails (with Reload), or when it comes back empty; the content otherwise. `placement="fill"` centres the states in the whole content area.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="flex min-h-80 flex-col p-5">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof QueryState>;

export const Loaded: Story = {};
export const Loading: Story = {
  args: { query: query(true, false), placement: 'fill' },
};
export const Failed: Story = { args: { query: query(false, true) } };
export const Empty: Story = { args: { isEmpty: true } };
