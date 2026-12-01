import type { Meta, StoryObj } from '@storybook/react-vite';

import { PreBlock } from './PreBlock';

const meta: Meta<typeof PreBlock> = {
  title: 'Data Display/PreBlock',
  component: PreBlock,
  tags: ['autodocs'],
  args: {
    lines: [
      'availability = web × db',
      '             = 99.95% × 99.9%',
      '             = 99.85%',
    ],
  },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'xs'] },
  },
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component:
          'Multi-line monospace text kept as written (`PreBlock`), with an optional copy button (`copyLabel` + `copiedLabel`). For shell commands with a `$` prompt HomePort has `@/core/CodeBlock`; for a value in running text, `Code`.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof PreBlock>;

export const Formula: Story = {};

export const WithCopy: Story = {
  args: { copyLabel: 'Copy', copiedLabel: 'Copied' },
};

export const NoWrap: Story = {
  args: {
    wrap: false,
    label: 'Executor log',
    size: 'xs',
    lines: [
      '2026-11-26T10:00:00Z executor started restore of component db-primary from package 4f1c2a…',
    ],
  },
};
