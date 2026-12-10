import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormApi } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { FormGroup } from '@/form';
import { renderWithProviders } from '@/test/harness';

import {
  isGroupAnswerComplete,
  RepeatingGroupAnswer,
  RepeatingGroupField,
  RepeatingGroupQuestion,
  validateGroupRows,
} from './RepeatingGroupField';

const group: RepeatingGroupQuestion = {
  uuid: 'group',
  required: true,
  min_items: null,
  max_items: 2,
  children: [
    {
      uuid: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
      description: 'Code',
      question_type: 'text_input',
      required: true,
    },
    {
      uuid: 'f0e1d2c3b4a5968778695a4b3c2d1e0f',
      description: 'Cores',
      question_type: 'number',
    },
  ],
};

const renderGroup = (initialRows?: Record<string, unknown>[], disabled?) => {
  let formApi: FormApi<any>;
  renderWithProviders(
    <Form
      onSubmit={() => undefined}
      mutators={{ ...arrayMutators }}
      initialValues={{ codes: initialRows }}
      render={({ form }) => {
        formApi = form;
        return (
          <RepeatingGroupField
            question={group}
            name="codes"
            disabled={disabled}
          />
        );
      }}
    />,
  );
  return () => formApi;
};

describe('validateGroupRows', () => {
  it('needs a row in a required group', () => {
    expect(validateGroupRows(group, [])).toBeTruthy();
    expect(validateGroupRows(group, [{}])).toBeUndefined();
  });

  it('bounds the rows by min_items and max_items', () => {
    const bounded = { ...group, required: false, min_items: 2, max_items: 3 };
    expect(validateGroupRows(bounded, [{}])).toBeTruthy();
    expect(validateGroupRows(bounded, [{}, {}])).toBeUndefined();
    expect(validateGroupRows(bounded, [{}, {}, {}, {}])).toBeTruthy();
  });

  it('lets an optional group stay empty', () => {
    expect(
      validateGroupRows({ ...group, required: false }, []),
    ).toBeUndefined();
  });
});

describe('RepeatingGroupField', () => {
  it('shows a column per question of the group', () => {
    renderGroup([{ [group.children[0].uuid]: 'LAMMPS' }]);
    expect(screen.getByText('Code *')).toBeInTheDocument();
    expect(screen.getByText('Cores')).toBeInTheDocument();
    expect(screen.getByDisplayValue('LAMMPS')).toBeInTheDocument();
  });

  it('adds rows keyed by question UUID up to the maximum', async () => {
    const form = renderGroup();
    const add = screen.getByRole('button', { name: /add row/i });
    await userEvent.click(add);
    await userEvent.type(screen.getByPlaceholderText('Answer'), 'GROMACS');
    expect(form().getState().values.codes).toEqual([
      { [group.children[0].uuid]: 'GROMACS' },
    ]);
    await userEvent.click(add);
    expect(form().getState().values.codes).toHaveLength(2);
    // Disabled with a reason: re-rendered inside its tooltip, and kept
    // focusable for it.
    expect(screen.getByRole('button', { name: /add row/i })).toHaveAttribute(
      'data-disabled',
    );
  });

  it('removes a row', async () => {
    const form = renderGroup([
      { [group.children[0].uuid]: 'LAMMPS' },
      { [group.children[0].uuid]: 'GROMACS' },
    ]);
    const [first] = screen.getAllByRole('button', { name: /remove/i });
    await userEvent.click(first);
    expect(form().getState().values.codes).toEqual([
      { [group.children[0].uuid]: 'GROMACS' },
    ]);
  });

  it("keeps a row's values with it when an earlier row is removed", async () => {
    const code = group.children[0];
    const cores = group.children[1];
    renderGroup([
      { [code.uuid]: 'LAMMPS', [cores.uuid]: 64 },
      { [code.uuid]: 'ClimSim' },
    ]);
    const [first] = screen.getAllByRole('button', { name: /remove/i });
    await userEvent.click(first);
    expect(screen.getByDisplayValue('ClimSim')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('64')).toBeNull();
  });

  it('says why a cell is invalid', async () => {
    renderGroup([{ [group.children[1].uuid]: 4 }]);
    await userEvent.click(screen.getByPlaceholderText('Answer'));
    await userEvent.tab();
    expect(screen.getByText(/required/i)).toBeInTheDocument();
  });

  it('offers neither adding nor removing when read-only', () => {
    renderGroup([{ [group.children[0].uuid]: 'LAMMPS' }], true);
    expect(screen.queryByRole('button', { name: /add row/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /remove/i })).toBeNull();
  });
});

describe('isGroupAnswerComplete', () => {
  const code = group.children[0];

  it('needs every required question answered in each row', () => {
    expect(isGroupAnswerComplete(group, [{ [code.uuid]: 'LAMMPS' }])).toBe(
      true,
    );
    expect(
      isGroupAnswerComplete(group, [
        { [code.uuid]: 'LAMMPS' },
        { [group.children[1].uuid]: 4 },
      ]),
    ).toBe(false);
  });

  it('needs at least the minimum of rows, and one', () => {
    expect(isGroupAnswerComplete(group, [])).toBe(false);
    expect(
      isGroupAnswerComplete({ ...group, min_items: 2 }, [
        { [code.uuid]: 'LAMMPS' },
      ]),
    ).toBe(false);
  });
});

describe('RepeatingGroupAnswer', () => {
  it('shows the rows as a table, with option labels', () => {
    const withSelect: RepeatingGroupQuestion = {
      ...group,
      children: [
        group.children[0],
        {
          uuid: 'kind',
          description: 'Kind',
          question_type: 'single_select',
          question_options: [{ uuid: 'gpu', label: 'GPU' }],
        },
      ],
    };
    renderWithProviders(
      <RepeatingGroupAnswer
        question={withSelect}
        rows={[{ [group.children[0].uuid]: 'LAMMPS', kind: ['gpu'] }]}
      />,
    );
    expect(screen.getByText('Kind')).toBeInTheDocument();
    expect(screen.getByText('LAMMPS')).toBeInTheDocument();
    expect(screen.getByText('GPU')).toBeInTheDocument();
  });
});

// jsdom lays nothing out, and no Testing Library query reads the layout
// classes around an element: the nearest ancestor with them.
const ancestor = (element: HTMLElement, selector: string) =>
  // eslint-disable-next-line testing-library/no-node-access
  element.closest(selector);

describe('RepeatingGroupField cells', () => {
  const contacts: RepeatingGroupQuestion = {
    uuid: 'contacts',
    required: false,
    children: [
      {
        uuid: 'name',
        description: 'Contact name',
        question_type: 'text_input',
      },
      {
        uuid: 'phone',
        description: 'Contact phone',
        question_type: 'phone_number',
      },
    ],
  };

  it('names each cell after its column, not after the group', () => {
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        mutators={{ ...arrayMutators }}
        initialValues={{ contacts: [{}] }}
        render={() => (
          <FormGroup label="Contacts">
            <RepeatingGroupField question={contacts} name="contacts" />
          </FormGroup>
        )}
      />,
    );
    expect(
      screen.getByRole('textbox', { name: 'Contact name' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: 'Contact phone' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Contacts' }),
    ).not.toBeInTheDocument();
  });

  it('keeps a cell wide enough to read, stacking a phone number to fit', () => {
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        mutators={{ ...arrayMutators }}
        initialValues={{ contacts: [{}] }}
        render={() => (
          <RepeatingGroupField question={contacts} name="contacts" />
        )}
      />,
    );
    // The table scrolls sideways rather than squeezing a cell below this.
    const number = screen.getByRole('textbox', { name: 'Contact phone' });
    expect(ancestor(number, '.min-w-50')).not.toBeNull();
    expect(
      ancestor(
        screen.getByRole('textbox', { name: 'Contact name' }),
        '.min-w-36',
      ),
    ).not.toBeNull();
    // The country code goes beside the number by the cell's width, not the
    // page's: a wide page has narrow cells.
    const country = screen.getByTestId('phone-country-code');
    expect(ancestor(country, '.\\@container')).not.toBeNull();
    expect(ancestor(country, '[class*="page-sm:flex-row"]')).toBeNull();
  });
});

describe('RepeatingGroupField phone cells on a form that submits', () => {
  const contacts: RepeatingGroupQuestion = {
    uuid: 'contacts',
    required: false,
    children: [
      {
        uuid: 'phone',
        description: 'Contact phone',
        question_type: 'phone_number',
      },
    ],
  };

  it('flags a number saved before numbers were checked as a hint', () => {
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        mutators={{ ...arrayMutators }}
        initialValues={{ contacts: [{ phone: '040-123 4567' }] }}
        render={() => (
          <RepeatingGroupField
            question={contacts}
            name="contacts"
            strictPhoneNumbers
          />
        )}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Enter this number with its country code to submit.',
    );
  });
});

describe('RepeatingGroupAnswer phone cells', () => {
  it('shows a stored number with its calling code apart', () => {
    renderWithProviders(
      <RepeatingGroupAnswer
        question={{
          uuid: 'contacts',
          children: [
            {
              uuid: 'phone',
              description: 'Contact phone',
              question_type: 'phone_number',
            },
          ],
        }}
        rows={[{ phone: '+49301234567' }]}
      />,
    );
    expect(screen.getByText('+49 301234567')).toBeInTheDocument();
  });
});
