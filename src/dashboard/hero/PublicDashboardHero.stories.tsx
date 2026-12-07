import { AtIcon, DeviceMobileIcon, HashIcon } from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { BaseButton } from 'waldur-ui';

import { StateIndicator } from '@/core/StateIndicator';
import { CallDetailsHeaderBody } from '@/proposals/details/CallDetailsHeaderBody';
import { Call } from '@/proposals/types';

import { PublicDashboardHero } from './PublicDashboardHero';

/**
 * `PublicDashboardHero` heads the organization, project, resource and call
 * pages: the identity card on the left and, from `md` up, a quick section
 * beside it (`quickBody`, `quickActions`, `quickFooter`).
 * `hideQuickSection` gives the identity card the full width.
 */
const meta: Meta<typeof PublicDashboardHero> = {
  title: 'Dashboard/PublicDashboardHero',
  component: PublicDashboardHero,
  parameters: { layout: 'padded' },
};
export default meta;

type Story = StoryObj<typeof PublicDashboardHero>;

const DAY = 24 * 60 * 60 * 1000;

const call = {
  name: 'HPC Spring Call 2027',
  customer_name: 'ACME Research',
  state: 'active',
  fixed_duration_in_days: 365,
  rounds: [
    {
      uuid: 'round-1',
      status: 'open',
      start_time: new Date(Date.now() - 10 * DAY).toISOString(),
      cutoff_time: new Date(Date.now() + 20 * DAY).toISOString(),
    },
  ],
} as unknown as Call;

/** A call's page (PublicCallDetailsHero): its open round, and Apply. */
export const WithQuickSection: Story = {
  args: {
    logoAlt: call.name,
    logoCircle: true,
    cardBordered: true,
    title: (
      <>
        <div className="flex flex-wrap gap-1.5 items-center">
          <h3 className="mb-0 leading-none">{call.name}</h3>
          <StateIndicator
            variant="success"
            label="Open"
            tone="outline"
            shape="pill"
          />
        </div>
        <p className="text-quaternary text-xs mb-0">{call.customer_name}</p>
      </>
    ),
    quickBody: <CallDetailsHeaderBody call={call} />,
    quickActions: (
      <div className="flex flex-col flex-wrap gap-1.5">
        <BaseButton variant="primary" size="lg" label="Apply to round" />
        <BaseButton variant="tertiary" size="lg" label="My Proposals" />
      </div>
    ),
  },
};

/** An organization's dashboard (CustomerProfile): the full width. */
export const WithoutQuickSection: Story = {
  args: {
    hideQuickSection: true,
    logoAlt: 'AR',
    logoCircle: true,
    cardBordered: true,
    title: (
      <div>
        <div className="flex items-center self-stretch gap-3 text-quaternary mb-2.5">
          <h3 className="mb-0">ACME Research</h3>
        </div>
        <div className="flex items-center self-stretch gap-4 flex-wrap text-quaternary leading-none">
          <span className="whitespace-nowrap">
            <AtIcon size={18} weight="duotone" className="me-1" />
            info@acme-research.example
          </span>
          <span className="whitespace-nowrap">
            <DeviceMobileIcon size={18} weight="duotone" className="me-1" />
            +372 555 0100
          </span>
          <span className="whitespace-nowrap">
            <HashIcon size={18} weight="duotone" className="me-1" />
            12345678
          </span>
        </div>
      </div>
    ),
    actions: <BaseButton variant="tertiary" label="Edit" />,
  },
};
