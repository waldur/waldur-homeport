import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import arrayMutators from 'final-form-arrays';
import { Form, useFormState } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import {
  RepeatingGroupField,
  RepeatingGroupQuestion,
} from './RepeatingGroupField';

// A desktop browser. jsdom can create a TouchEvent, so react-select takes it
// for a touch device and blurs the input on every pick, which closes any
// menu: on a desktop it stays open. Set before react-select loads: it reads
// this once, for its defaults.
vi.hoisted(() => {
  const createEvent = document.createEvent.bind(document);
  document.createEvent = ((type: string) => {
    if (type === 'TouchEvent') throw new Error('Not a touch device');
    return createEvent(type);
  }) as typeof document.createEvent;
});

const FormValues = () => {
  const { values } = useFormState();
  return <span data-testid="values" data-values={JSON.stringify(values)} />;
};

const formValues = () =>
  JSON.parse(screen.getByTestId('values').getAttribute('data-values'));

// Defined once: the group's columns are built from its questions, and a new
// question on every render would build them, and remount the cells, anew.
const group: RepeatingGroupQuestion = {
  uuid: 'group',
  children: [
    {
      uuid: 'tags',
      description: 'Tags',
      question_type: 'multi_select',
      question_options: [
        { uuid: 'o1', label: 'First' },
        { uuid: 'o2', label: 'Second' },
      ],
    },
  ],
};

// The same, choosing one option at most.
const capped: RepeatingGroupQuestion = {
  ...group,
  children: [{ ...group.children[0], max_selections: 1 }],
};

const renderGroup = (rows: Record<string, unknown>[], question = group) =>
  renderWithProviders(
    <Form
      onSubmit={() => undefined}
      mutators={{ ...arrayMutators }}
      initialValues={{ rows }}
      render={() => (
        <>
          <RepeatingGroupField question={question} name="rows" />
          <FormValues />
        </>
      )}
    />,
  );

describe('a multi-select in a repeating group row', () => {
  it('keeps its menu open for several picks', async () => {
    const user = userEvent.setup();
    renderGroup([{}]);
    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    // From the keyboard: a click on the portalled option takes the focus
    // off the input under jsdom, which closes any menu.
    await user.keyboard('{Enter}');

    expect(formValues().rows[0].tags).toEqual(['o1']);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{ArrowDown}{Enter}');

    expect(formValues().rows[0].tags).toEqual(['o1', 'o2']);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('closes its menu when the page scrolls', async () => {
    const user = userEvent.setup();
    renderGroup([{}]);
    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    fireEvent.scroll(document);

    await waitFor(() =>
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument(),
    );
  });

  it('says how many to choose, and holds back options past the maximum', async () => {
    const user = userEvent.setup();
    renderGroup([{}], capped);
    expect(screen.getByText('Choose up to one option.')).toBeInTheDocument();
    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(formValues().rows[0].tags).toEqual(['o1']);

    expect(screen.getByRole('option', { name: /Second/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
