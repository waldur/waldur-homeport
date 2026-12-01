import {
  BuildingsIcon,
  ChartPieSliceIcon,
  ClipboardTextIcon,
  LifebuoyIcon,
  MegaphoneSimpleIcon,
  PackageIcon,
  ShieldCheckIcon,
  UserCircleIcon,
} from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';

import { BaseButton } from '../Button';
import { ModalProvider, ModalRoot, useModal } from '../Dialog';

import { ModeOption, ModeOptionGroup, ModePickerDialog } from './ModePicker';

const meta: Meta<typeof ModePickerDialog> = {
  title: 'Navigation/ModePicker',
  parameters: {
    docs: {
      description: {
        component:
          "The workspace switcher SidebarModeCard opens. The mode list is the consumer's, like OrgSwitcher's org list — this component owns the dialog shape and the selected treatment only.",
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof ModePickerDialog>;

const modes: ModeOption[] = [
  {
    key: 'end-user',
    title: 'End user',
    description:
      'For researchers and individual members who need to request and manage their own resources.',
    icon: <UserCircleIcon size={22} weight="bold" />,
    variant: 'blue',
  },
  {
    key: 'service-provider',
    title: 'Service provider',
    description:
      'For teams that provide cloud resources to customers through the Waldur marketplace.',
    icon: <PackageIcon size={22} weight="bold" />,
    variant: 'purple',
  },
  {
    key: 'proposal-reviewer',
    title: 'Proposal reviewer',
    description: 'For reviewers evaluating submitted proposals for open calls.',
    icon: <ClipboardTextIcon size={22} weight="bold" />,
    variant: 'warning',
  },
  {
    key: 'organisation-admin',
    title: 'Organisation admin',
    description:
      'For organisation administrators managing projects, members, quotas and invoices.',
    icon: <BuildingsIcon size={22} weight="bold" />,
    variant: 'moss',
  },
  {
    key: 'call-manager',
    title: 'Call manager',
    description: 'Open and close calls, manage proposal lifecycles.',
    icon: <MegaphoneSimpleIcon size={22} weight="bold" />,
    variant: 'indigo',
  },
  {
    key: 'finance-reporting',
    title: 'Finance & reporting',
    description:
      'Invoices, cost analytics and financial reporting across organisations.',
    icon: <ChartPieSliceIcon size={22} weight="bold" />,
    variant: 'blue',
  },
  {
    key: 'support-agent',
    title: 'Support agent',
    description:
      'Handle customer support tickets and investigate issues via audit logs.',
    icon: <LifebuoyIcon size={22} weight="bold" />,
    variant: 'danger',
  },
  {
    key: 'platform-admin',
    title: 'Platform admin',
    description:
      'The full Waldur HomePort with every section. Use this for tasks that span domains.',
    icon: <ShieldCheckIcon size={22} weight="bold" />,
    variant: 'neutral',
  },
];

const Picker = () => {
  const { openDialog } = useModal();
  const [value, setValue] = useState('organisation-admin');
  const open = (current: string) =>
    openDialog(ModePickerDialog, {
      size: 'lg',
      resolve: {
        title: 'Choose your workspace',
        description:
          'You have access to multiple modes. Each gives you a tailored view of Waldur for a specific job. You can switch anytime from the sidebar.',
        modes,
        value: current,
        onSelect: setValue,
      },
    });
  // Open on load, so the dialog itself is what the story shows.
  useEffect(() => {
    open(value);
  }, []);
  return (
    <BaseButton
      variant="primary"
      label={`Workspace: ${value}`}
      onClick={() => open(value)}
    />
  );
};

/** Opened through openDialog, as SidebarModeCard does. */
export const AllModes: Story = {
  render: () => (
    <ModalProvider>
      <div className="p-5">
        <Picker />
      </div>
      <ModalRoot />
    </ModalProvider>
  ),
};

const OptionGroup = ({
  size,
  columns,
  count,
}: {
  size?: 'sm' | 'md';
  columns?: 1 | 2;
  count: number;
}) => {
  const [value, setValue] = useState('end-user');
  return (
    <div className={columns === 1 ? 'max-w-105 p-5' : 'max-w-200 p-5'}>
      <ModeOptionGroup
        options={modes.slice(0, count)}
        value={value}
        onSelect={setValue}
        ariaLabel="Workspace"
        size={size}
        columns={columns}
      />
    </div>
  );
};

/** ModeOptionGroup on its own, outside the dialog: a page or a wizard step. */
export const OptionGroupInline: Story = {
  render: () => <OptionGroup size="md" count={4} />,
};

/** The dialog's dense cards (`size="sm"`), in one column. */
export const OptionGroupSingleColumn: Story = {
  render: () => <OptionGroup columns={1} count={3} />,
};
