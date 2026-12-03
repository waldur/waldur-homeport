import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { ScopeSwitcher } from './ScopeSwitcher';

const ORGANISATIONS = [
  { id: 'o1', name: 'Demo Organization' },
  { id: 'o2', name: 'Research Lab North' },
  { id: 'o3', name: 'University Hospital' },
];

const Demo = () => {
  const [selected, setSelected] = useState('o1');
  return (
    <ScopeSwitcher
      label="Organisations"
      scopes={ORGANISATIONS}
      selectedId={selected}
      onSelect={setSelected}
    />
  );
};

const meta: Meta<typeof ScopeSwitcher> = {
  title: 'Layout/ScopeSwitcher',
  component: ScopeSwitcher,
  parameters: {
    docs: {
      description: {
        component:
          'The top bar’s organisation (or service provider) switcher, for `AppShell`’s `orgSwitcher` slot: the selected one’s initials and name, opening the list of the others. Nothing without a selection; no list for a single one.',
      },
    },
  },
};
export default meta;

export const Organisations: StoryObj<typeof ScopeSwitcher> = {
  render: () => <Demo />,
};
