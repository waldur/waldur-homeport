import {
  CheckIcon,
  ClockCountdownIcon,
  FileDashedIcon,
  XIcon,
} from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { StatusBadge, StatusBadgeMap } from './StatusBadge';

const MAP: StatusBadgeMap = {
  draft: {
    variant: 'neutral',
    label: 'Draft',
    icon: <FileDashedIcon weight="bold" />,
  },
  active: {
    variant: 'success',
    label: 'Active',
    icon: <CheckIcon weight="bold" />,
  },
  pending: {
    variant: 'warning',
    label: 'Pending',
    icon: <ClockCountdownIcon weight="bold" />,
  },
  error: {
    variant: 'danger',
    label: 'Error',
    icon: <XIcon weight="bold" />,
  },
};

const meta: Meta<typeof StatusBadge> = {
  title: 'Data Display/StatusBadge',
  component: StatusBadge,
  tags: ['autodocs'],
  args: { status: 'active', map: MAP },
  argTypes: {
    status: {
      control: 'select',
      options: ['draft', 'active', 'pending', 'error', 'unknown_state'],
    },
  },
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component:
          'A backend status as a Badge, looked up in a `{ status: { variant, label, icon? } }` map. A status the map does not know shows its raw value in the `fallback` variant (neutral). `createStatusBadge(map)` binds a map into a component; pass a function so translated labels are read at render.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof StatusBadge>;

export const Known: Story = {};

export const Unknown: Story = { args: { status: 'unknown_state' } };

export const All: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {[...Object.keys(MAP), 'unknown_state'].map((status) => (
        <StatusBadge key={status} status={status} map={MAP} />
      ))}
    </div>
  ),
};
