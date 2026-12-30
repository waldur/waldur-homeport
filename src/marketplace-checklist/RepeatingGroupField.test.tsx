import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormApi } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { Form } from 'react-final-form';
import { afterEach, describe, expect, it } from 'vitest';

import {
  fitsTable,
  isGroupAnswerComplete,
  RepeatingGroupField,
  RepeatingGroupQuestion,
  validateGroupRows,
} from 'waldur-projects';
import { RepeatingGroupAnswer } from 'waldur-projects';

import { FormGroup } from '@/form';
import { renderWithProviders } from '@/test/harness';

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

  it('asks an optional group for its minimum only once it has a row', () => {
    const optional = { ...group, required: false, min_items: 2 };
    expect(validateGroupRows(optional, undefined)).toBeUndefined();
    expect(validateGroupRows(optional, [])).toBeUndefined();
    expect(validateGroupRows(optional, [{}])).toBe('Add at least 2 rows.');
    expect(validateGroupRows({ ...optional, required: true }, [])).toBe(
      'Add at least 2 rows.',
    );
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

describe('RepeatingGroupField rules across rows', () => {
  const code = group.children[0];
  const cores = group.children[1];
  const ruled: RepeatingGroupQuestion = {
    ...group,
    max_items: 5,
    column_totals: [{ question: cores.uuid, max: 100 }],
    unique_columns: [code.uuid],
  };
  const renderRuled = (rows: Record<string, unknown>[], question = ruled) =>
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        mutators={{ ...arrayMutators }}
        initialValues={{ codes: rows }}
        render={() => <RepeatingGroupField question={question} name="codes" />}
      />,
    );

  it('shows the running total of a column against its limit', () => {
    renderRuled([{ [cores.uuid]: 30 }, { [cores.uuid]: 20.5 }]);
    expect(
      screen.getByText('Cores: 50.5 in total, at most 100'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('warns when the rows add up to more than the limit', () => {
    renderRuled([{ [cores.uuid]: 70 }, { [cores.uuid]: 70 }]);
    expect(screen.getByRole('status')).toHaveTextContent(
      '“Cores” adds up to 140 over the rows; at most 100 is allowed.',
    );
  });

  it('warns while an exact total is not met', () => {
    renderRuled([{ [cores.uuid]: 60 }], {
      ...ruled,
      required: true,
      column_totals: [{ question: cores.uuid, max: 100, exact: true }],
    });
    expect(
      screen.getByText('Cores: 60 in total, to be exactly 100'),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      /exactly 100 to submit/,
    );
  });

  it('does not say an optional group stands in the way of submitting', () => {
    renderRuled([{ [cores.uuid]: 60 }], {
      ...ruled,
      required: false,
      column_totals: [{ question: cores.uuid, max: 100, exact: true }],
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'The rows must add up to exactly 100 for the answer to count.',
    );
    expect(screen.getByRole('status')).not.toHaveTextContent(/to submit/);
  });

  it('flags a row repeating an earlier answer in a unique column', () => {
    renderRuled([
      { [code.uuid]: 'LAMMPS' },
      { [code.uuid]: 'GROMACS' },
      { [code.uuid]: ' lammps ' },
    ]);
    expect(screen.getByText('Same answer as row 1.')).toBeInTheDocument();
    // The repeating cell is marked invalid, and points at why.
    const repeated = screen.getByDisplayValue('lammps');
    expect(repeated).toHaveAttribute('aria-invalid', 'true');
    expect(repeated).toHaveAccessibleDescription('Same answer as row 1.');
    expect(screen.getByRole('status')).toHaveTextContent(
      '“Code” has the same answer in rows 1 and 3; each row needs a different one.',
    );
  });

  it('marks a repeated phone number or country invalid', () => {
    const [day, phone, country] = [
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1',
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa2',
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa3',
    ];
    const row = {
      [day]: '2026-03-01',
      [phone]: '+3725551234',
      [country]: 'EE',
    };
    renderRuled([row, { ...row }], {
      ...group,
      max_items: 5,
      children: [
        { uuid: day, description: 'Start', question_type: 'date' },
        { uuid: phone, description: 'Phone', question_type: 'phone_number' },
        { uuid: country, description: 'Country', question_type: 'country' },
      ],
      unique_columns: [day, phone, country],
    });
    expect(screen.getAllByText('Same answer as row 1.')).toHaveLength(3);
    // The second row repeats the first, and its cells are marked. The date
    // picker is a plain input in tests (test/mocks/date.tsx); DateField
    // reads the same `isInvalid` the phone number box does.
    const [, first, second] = screen.getAllByRole('row');
    const marked = (row: HTMLElement) =>
      ['textbox', 'combobox']
        .flatMap((role) => within(row).queryAllByRole(role))
        .filter((element) => element.getAttribute('aria-invalid') === 'true')
        .map((element) => element.getAttribute('aria-label'));
    expect(marked(first)).toEqual([]);
    expect(marked(second)).toEqual(['Phone', 'Country']);
  });

  it('shows nothing for a group without rules', () => {
    renderRuled([{ [code.uuid]: 'A' }, { [code.uuid]: 'A' }], group);
    expect(screen.queryByTestId('group-column-rules')).toBeNull();
  });
});

describe('isGroupAnswerComplete', () => {
  const code = group.children[0];

  it('needs the rules across rows kept', () => {
    const cores = group.children[1];
    const ruled = {
      ...group,
      column_totals: [{ question: cores.uuid, max: 10, exact: true }],
      unique_columns: [code.uuid],
    };
    const rows = (a, b, x, y) => [
      { [code.uuid]: a, [cores.uuid]: x },
      { [code.uuid]: b, [cores.uuid]: y },
    ];
    expect(isGroupAnswerComplete(ruled, rows('A', 'B', 4, 6))).toBe(true);
    // Short of an exact total, above it, or an answer repeated.
    expect(isGroupAnswerComplete(ruled, rows('A', 'B', 4, 5))).toBe(false);
    expect(isGroupAnswerComplete(ruled, rows('A', 'B', 4, 7))).toBe(false);
    expect(isGroupAnswerComplete(ruled, rows('A', 'a', 4, 6))).toBe(false);
  });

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

  it('needs a required multi-select to reach its minimum in each row', () => {
    const tags = {
      uuid: 'tags',
      description: 'Tags',
      question_type: 'multi_select',
      required: true,
      min_selections: 2,
      question_options: [
        { uuid: 'o1', label: 'First' },
        { uuid: 'o2', label: 'Second' },
      ],
    };
    const withTags = { ...group, children: [tags] };
    expect(isGroupAnswerComplete(withTags, [{ tags: ['o1'] }])).toBe(false);
    expect(isGroupAnswerComplete(withTags, [{ tags: ['o1', 'o2'] }])).toBe(
      true,
    );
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

// The AI for Science "AI technology" group: five questions, two of them text
// areas. Its table was wider than the form and hid the fifth column.
const technology: RepeatingGroupQuestion = {
  uuid: 'technology',
  required: true,
  children: [
    {
      uuid: 'kinds',
      description: 'Technology',
      question_type: 'multi_select',
      question_options: [{ uuid: 'llm', label: 'LLM' }],
    },
    {
      uuid: 'stage',
      description: 'Stage',
      question_type: 'single_select',
      question_options: [{ uuid: 'pilot', label: 'Pilot' }],
    },
    { uuid: 'use', description: 'Use', question_type: 'text_area' },
    {
      uuid: 'share',
      description: 'Share (%)',
      question_type: 'number',
      required: true,
    },
    { uuid: 'notes', description: 'Notes', question_type: 'text_area' },
  ],
};

// Destructured: the lint rule reads `.children` as DOM node access.
const { children: codeQuestions } = group;
const { children: technologyQuestions } = technology;

describe('fitsTable', () => {
  it('keeps a table for a few short inputs', () => {
    expect(fitsTable(codeQuestions)).toBe(true);
    expect(
      fitsTable([
        ...codeQuestions,
        { uuid: 'd', description: 'Date', question_type: 'date' },
      ]),
    ).toBe(true);
  });

  it('keeps a table for a single question, wide or not', () => {
    expect(
      fitsTable([
        { uuid: 'r', description: 'Reply', question_type: 'text_area' },
      ]),
    ).toBe(true);
  });

  it('gives up the table for more columns or a wide answer', () => {
    expect(fitsTable(technologyQuestions)).toBe(false);
    expect(
      fitsTable([
        codeQuestions[0],
        { uuid: 'n', description: 'Notes', question_type: 'text_area' },
      ]),
    ).toBe(false);
  });
});

describe('RepeatingGroupField with questions that do not fit a table', () => {
  const renderTechnology = (rows: Record<string, unknown>[]) => {
    let formApi: FormApi<any>;
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        mutators={{ ...arrayMutators }}
        initialValues={{ technology: rows }}
        render={({ form }) => {
          formApi = form;
          return (
            <RepeatingGroupField question={technology} name="technology" />
          );
        }}
      />,
    );
    return () => formApi;
  };

  it('lays each row out as a card with every question labelled', () => {
    renderTechnology([{ share: 60 }, { share: 40 }]);
    expect(screen.queryByRole('table')).toBeNull();
    const first = screen.getByRole('group', { name: 'Row 1' });
    expect(screen.getByRole('group', { name: 'Row 2' })).toBeInTheDocument();
    expect(within(first).getByLabelText('Share (%)')).toHaveValue(60);
    expect(within(first).getAllByLabelText(/Use|Notes/)).toHaveLength(2);
    // A select takes its label from the card, as a text box does.
    expect(within(first).getByLabelText('Technology')).toBeInTheDocument();
    expect(within(first).getByLabelText('Stage')).toBeInTheDocument();
  });

  it('lets a text area take a line of its own', () => {
    renderTechnology([{}]);
    const row = screen.getByRole('group', { name: 'Row 1' });
    expect(
      ancestor(within(row).getByLabelText('Notes'), '[class*="col-span-2"]'),
    ).not.toBeNull();
    expect(
      ancestor(
        within(row).getByLabelText('Share (%)'),
        '[class*="col-span-2"]',
      ),
    ).toBeNull();
  });

  it('removes the row whose card it is', async () => {
    const form = renderTechnology([{ share: 60 }, { share: 40 }]);
    await userEvent.click(
      within(screen.getByRole('group', { name: 'Row 1' })).getByRole('button', {
        name: /remove/i,
      }),
    );
    expect(form().getState().values.technology).toEqual([{ share: 40 }]);
    expect(screen.queryByRole('group', { name: 'Row 2' })).toBeNull();
    // The card left is the second row's, with its answer.
    expect(
      within(screen.getByRole('group', { name: 'Row 1' })).getByLabelText(
        'Share (%)',
      ),
    ).toHaveValue(40);
  });

  it('adds a row as a new card', async () => {
    const form = renderTechnology([{ share: 60 }]);
    await userEvent.click(screen.getByRole('button', { name: /add row/i }));
    expect(form().getState().values.technology).toHaveLength(2);
    expect(screen.getByRole('group', { name: 'Row 2' })).toBeInTheDocument();
  });

  it('says why a question is invalid in its own row', async () => {
    renderTechnology([{ share: 60 }, {}]);
    const second = screen.getByRole('group', { name: 'Row 2' });
    await userEvent.click(within(second).getByLabelText('Share (%)'));
    await userEvent.tab();
    expect(within(second).getByText(/required/i)).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: 'Row 1' })).queryByText(
        /required/i,
      ),
    ).toBeNull();
  });
});

describe('RepeatingGroupAnswer with questions that do not fit a table', () => {
  it('shows each row as a card of labelled answers', () => {
    renderWithProviders(
      <RepeatingGroupAnswer
        question={technology}
        rows={[{ kinds: ['llm'], share: 60 }, { share: 40 }]}
      />,
    );
    expect(screen.queryByRole('table')).toBeNull();
    const first = screen.getByRole('group', { name: 'Row 1' });
    expect(within(first).getByText('LLM')).toBeInTheDocument();
    expect(within(first).getByText('Share (%)')).toBeInTheDocument();
    expect(within(first).getByText('60')).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: 'Row 2' })).getByText('40'),
    ).toBeInTheDocument();
  });
});

describe('RepeatingGroupField row cards, labels of their own controls', () => {
  it('names the group of a control that FieldScope does not label', () => {
    const consent: RepeatingGroupQuestion = {
      ...technology,
      children: [
        ...technologyQuestions,
        { uuid: 'ok', description: 'Consent given', question_type: 'boolean' },
      ],
    };
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        mutators={{ ...arrayMutators }}
        initialValues={{ consent: [{}] }}
        render={() => <RepeatingGroupField question={consent} name="consent" />}
      />,
    );
    const row = screen.getByRole('group', { name: 'Row 1' });
    expect(
      within(row).getByRole('group', { name: 'Consent given' }),
    ).toBeInTheDocument();
  });
});

describe('RepeatingGroupField where a table would not fit', () => {
  const offsetWidth = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'offsetWidth',
  );
  afterEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth);
  });

  const renderAt = (width: number) => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get: () => width,
    });
    renderGroup([{ [codeQuestions[0].uuid]: 'LAMMPS' }]);
  };

  it('lays even a few short inputs out as cards on a phone', () => {
    renderAt(343);
    expect(screen.queryByRole('table')).toBeNull();
    expect(
      within(screen.getByRole('group', { name: 'Row 1' })).getByLabelText(
        'Code',
      ),
    ).toHaveValue('LAMMPS');
  });

  it('keeps the table where it fits', () => {
    renderAt(708);
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
});
