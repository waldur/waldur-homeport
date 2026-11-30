import { CaretDownIcon } from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleToggle,
  CollapsibleTrigger,
} from './Collapsible';

const meta: Meta<typeof Collapsible> = {
  title: 'Data Display/Collapsible',
  component: Collapsible,
  parameters: {
    docs: {
      description: {
        component:
          'A single show/hide panel on Radix Collapsible. Unstyled apart from the slide, so the caller owns the look. `keepMounted` keeps the children mounted (hidden) while closed — needed for form fields, whose values and validation would otherwise be dropped.',
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof Collapsible>;

const Panel = ({ keepMounted }: { keepMounted?: boolean }) => (
  <div className="max-w-sm bg-page p-5">
    <Collapsible
      keepMounted={keepMounted}
      className="rounded-md border border-secondary bg-card text-primary"
    >
      <CollapsibleTrigger className="group flex w-full items-center justify-between px-5 py-4 text-sm font-semibold">
        Advanced settings
        <CaretDownIcon
          size={16}
          weight="bold"
          aria-hidden="true"
          className="transition-transform duration-200 group-data-[state=open]:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col gap-1.5 px-5 pb-4 text-sm">
          <label htmlFor={`note-${keepMounted}`}>Note</label>
          <input
            id={`note-${keepMounted}`}
            className="rounded-md border border-secondary px-2.5 py-1.5"
            placeholder="Type, collapse, reopen"
          />
        </div>
      </CollapsibleContent>
    </Collapsible>
  </div>
);

/**
 * Default: animated, and the panel's children unmount while closed — text
 * typed into the field is lost when you collapse and reopen.
 */
export const Default: Story = {
  render: () => <Panel />,
};

/**
 * `keepMounted`: children stay mounted and hidden while closed, so the typed
 * text survives collapse and reopen. Slides via a grid-row transition.
 */
export const KeepMounted: Story = {
  render: () => <Panel keepMounted />,
};

/**
 * `CollapsibleToggle`: a small text button whose caret, and optionally its
 * label, follow the panel's open state, read from the Collapsible.
 */
export const Toggle: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-4 bg-page p-5 text-sm">
      <Collapsible>
        <CollapsibleToggle label="+ 4 volumes" className="px-0" />
        <CollapsibleContent>
          <ul className="mt-1 mb-0 list-none ps-0">
            <li>data-01</li>
            <li>data-02</li>
          </ul>
        </CollapsibleContent>
      </Collapsible>
      <Collapsible>
        <CollapsibleToggle showLabel="Show fields" hideLabel="Hide fields" />
        <CollapsibleContent>
          <p className="mb-0">Every field the target is missing.</p>
        </CollapsibleContent>
      </Collapsible>
    </div>
  ),
};
