import type { Meta, StoryObj } from '@storybook/react-vite';

import { Badge } from '../Badge';

import { TagList } from './TagList';

const names = ['web-01', 'web-02', 'db-primary', 'db-replica', 'cache'];

const meta: Meta<typeof TagList> = {
  title: 'Data Display/TagList',
  component: TagList,
  tags: ['autodocs'],
  args: {
    items: names,
    max: 3,
    size: 'sm',
    moreLabel: (count: number) => `+${count} more`,
  },
  argTypes: {
    overflow: { control: 'inline-radio', options: ['tooltip', 'popover'] },
    size: { control: 'inline-radio', options: [undefined, 'sm', 'lg'] },
  },
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component:
          'A few items as tags, the rest behind a "+N" button. `tooltip` overflow lists the hidden items as text on hover and focus; `popover` opens them, for items that are links. The hidden items are always in screen-reader-only text too. `moreLabel` is the caller’s translated text.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof TagList>;

export const Tooltip: Story = {};

export const Popover: Story = { args: { overflow: 'popover' } };

export const AllFit: Story = { args: { items: names.slice(0, 2) } };

export const Badges: Story = {
  args: {
    items: names.map((name) => ({ key: name, label: name, text: name })),
    max: 1,
    moreAs: 'badge',
    // As the app's property badge list: small badges and a bare "+N".
    moreLabel: (count: number) => `+${count}`,
    renderItem: (item) => (
      <Badge variant="neutral" size="sm">
        {item.label}
      </Badge>
    ),
  },
};

// Items that are plain text (component usages on a resource card): the
// "+N" is a text link, not a tag, so it reads as the control it is.
export const PlainText: Story = {
  args: {
    items: names.map((name) => ({ key: name, label: name, text: name })),
    max: 3,
    moreAs: 'link',
    renderItem: (item) => <span className="text-sm">{item.label}</span>,
    className: 'gap-x-3',
  },
};
