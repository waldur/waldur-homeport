import {
  ChartPieSliceIcon,
  KeyIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Sidebar, SidebarContent, SidebarProvider } from 'waldur-ui';

import { ScopeSectionsNav } from './ScopeSectionsNav';

type Section = 'overview' | 'keys' | 'usage';

const SECTIONS = [
  {
    key: 'overview' as const,
    label: 'Overview',
    icon: <SquaresFourIcon size={20} weight="bold" />,
  },
  {
    key: 'keys' as const,
    label: 'API keys',
    icon: <KeyIcon size={20} weight="bold" />,
  },
  {
    key: 'usage' as const,
    label: 'Usage & limits',
    icon: <ChartPieSliceIcon size={20} weight="bold" />,
  },
];

const PROJECTS = Array.from({ length: 11 }, (_, index) => ({
  id: `p${index + 1}`,
  title: `Project ${index + 1}`,
}));

const Demo = () => {
  const [scope, setScope] = useState('p1');
  const [section, setSection] = useState<Section>('overview');
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarContent>
          <ScopeSectionsNav<Section>
            label="PROJECTS"
            scopes={PROJECTS}
            sections={SECTIONS}
            activeScopeId={scope}
            activeSection={section}
            onSelect={(id, key) => {
              setScope(id);
              setSection(key);
            }}
          />
        </SidebarContent>
      </Sidebar>
    </SidebarProvider>
  );
};

const meta: Meta<typeof ScopeSectionsNav> = {
  title: 'Layout/ScopeSectionsNav',
  component: ScopeSectionsNav,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The sidebar of an app scoped to projects: every project, the active one open on the app’s sections. Opening another project moves to its first section; more than 8 fold under "Show more".',
      },
    },
  },
};
export default meta;

export const Projects: StoryObj<typeof ScopeSectionsNav> = {
  render: () => <Demo />,
};
