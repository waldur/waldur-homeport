import { PlusIcon } from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { BaseButton, NoResult, StatCardGrid } from 'waldur-ui';

import { Page } from './Page';
import { PageHeader } from './PageHeader';
import { PageSection, SectionCard } from './PageSection';

const meta: Meta<typeof Page> = {
  title: 'Layout/Page',
  component: Page,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A page inside the app frame, from `waldur-layout`: `Page` (the column), `PageHeader` (breadcrumbs or a context line, title, badge, description, actions; a page about one object uses the portal’s hero card instead), then `PageSection`s and `SectionCard`s. Router-agnostic, for the portal and the micro-apps alike.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof Page>;

/** An overview: a header with an action, figures, and a section of cards. */
export const Overview: Story = {
  render: (args) => (
    <Page {...args}>
      <PageHeader
        context="Research Lab"
        title="Alpha project"
        description="The inference services of this project, and your keys for them."
        actions={
          <BaseButton
            variant="tertiary"
            iconNode={<PlusIcon weight="bold" />}
            label="Add a service"
          />
        }
      />
      <StatCardGrid
        spaceless
        stats={[
          { label: 'Services', value: '2' },
          { label: 'Your keys', value: '3' },
          { label: 'Spent this month', value: '€18.40' },
        ]}
      />
      <PageSection
        title="Preordered platform"
        description="What the project has, ready to use."
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SectionCard title="Compute quota" description="Dev Sandbox">
            <p className="text-sm text-tertiary">12 of 32 vCPU in use.</p>
          </SectionCard>
          <SectionCard title="Kubernetes cluster">
            <NoResult
              title="Not ordered for this project"
              message={null}
              noAction
            />
          </SectionCard>
        </div>
      </PageSection>
    </Page>
  ),
};
