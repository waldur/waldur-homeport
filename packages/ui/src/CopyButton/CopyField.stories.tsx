import type { Meta, StoryObj } from '@storybook/react-vite';

import { FormField, FormLabel, FormText } from '../Form';

import { CopyField } from './CopyField';

const meta: Meta<typeof CopyField> = {
  title: 'Actions/CopyField',
  component: CopyField,
  args: {
    value: 'https://example.org/invitations/3f2a9c',
    'aria-label': 'Invitation link',
  },
  parameters: {
    docs: {
      description: {
        component:
          'A read-only value with a copy button after it: an invitation link, a feed URL, a token shown once. `secret` masks it with a show/hide button. Read-only rather than disabled, so the value stays legible and selectable; focusing it selects all of it.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CopyField>;

export const Playground: Story = {};

export const Secret: Story = {
  args: {
    value: 'wld_sk_live_7c41e09b2d',
    secret: true,
    'aria-label': 'API token',
    copyLabel: 'Copy API token',
  },
};

export const InAField: Story = {
  render: () => (
    <div className="max-w-md p-5">
      <FormField>
        <FormLabel>API token</FormLabel>
        <CopyField value="wld_sk_live_7c41e09b2d" secret name="API token" />
        <FormText variant="muted">
          This token won’t be shown again, but you can regenerate it later.
        </FormText>
      </FormField>
    </div>
  ),
};
