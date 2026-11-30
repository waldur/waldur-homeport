import { QuestionIcon } from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { ExplainerButton } from './ExplainerButton';

const meta: Meta<typeof ExplainerButton> = {
  title: 'Actions/ExplainerButton',
  component: ExplainerButton,
  tags: ['autodocs'],
  args: { label: 'How it works', onClick: fn() },
  argTypes: {
    variant: { control: 'inline-radio', options: ['button', 'link'] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
  },
  parameters: {
    docs: {
      description: {
        component:
          'The trigger for an explanation of how a page or a figure works. The app opens its own dialog (lazily) from `onClick`; this is only the button. `button` sits with a page’s actions, `link` in a tile’s footer or a line of text.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof ExplainerButton>;

export const Button: Story = {};

export const Large: Story = { args: { size: 'lg' } };

export const Link: Story = {
  args: { variant: 'link', label: 'How is this calculated?' },
};

export const LinkWithIcon: Story = {
  args: {
    variant: 'link',
    label: 'How is this calculated?',
    icon: <QuestionIcon weight="bold" />,
  },
};
