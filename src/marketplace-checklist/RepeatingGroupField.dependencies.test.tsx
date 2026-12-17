import { act, screen, within } from '@testing-library/react';
import { FormApi } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { getDependencyCheck } from 'waldur-projects';
import {
  fitsTable,
  getShownChildren,
  isGroupAnswerComplete,
  RepeatingGroupField,
  RepeatingGroupQuestion,
} from 'waldur-projects';

import { renderWithProviders } from '@/test/harness';

import { RepeatingGroupAnswer } from './RepeatingGroupAnswer';

// The checklist's top-level questions: the group's rule names one of them.
const topLevel = [{ uuid: 'duration', description: 'Project duration' }];
const fieldNameOf = (question: { uuid: string }) => question.uuid;
const checkFor = (values: Record<string, unknown>) =>
  getDependencyCheck(topLevel, fieldNameOf, values);

// Asked only of a long project, in every row.
const hours = {
  uuid: 'hours',
  description: 'Core hours',
  question_type: 'number',
  required: true,
  dependencies_info: {
    logic: 'and' as const,
    conditions: [
      {
        question_uuid: 'duration',
        question_description: 'Project duration',
        operator: 'equals',
        required_value: 'long',
      },
    ],
  },
};
const code = {
  uuid: 'code',
  description: 'Code',
  question_type: 'text_input',
  required: true,
};
const notes = {
  uuid: 'notes',
  description: 'Notes',
  question_type: 'text_area',
};

// A table either way, and cards either way (a text area rules a table out).
const partitions: RepeatingGroupQuestion = {
  uuid: 'partitions',
  required: true,
  children: [code, hours],
};
const allocations: RepeatingGroupQuestion = {
  uuid: 'allocations',
  required: true,
  children: [code, notes, hours],
};

const twoRows = [
  { code: 'LAMMPS', hours: 1000 },
  { code: 'GROMACS', hours: 2000 },
];

const renderGroup = (
  question: RepeatingGroupQuestion,
  duration: string,
  rows: Record<string, unknown>[] = twoRows,
) => {
  let formApi: FormApi<any>;
  renderWithProviders(
    <Form
      onSubmit={() => undefined}
      mutators={{ ...arrayMutators }}
      initialValues={{ duration, rows }}
      render={({ form, values }) => {
        formApi = form;
        return (
          <RepeatingGroupField
            question={question}
            name="rows"
            meetsDependencies={checkFor(values)}
          />
        );
      }}
    />,
  );
  return () => formApi;
};

const answer = (form: () => FormApi<any>, duration: string) =>
  act(() => {
    form().change('duration', duration);
  });

describe('RepeatingGroupField, a question shown by a top-level answer, in a table', () => {
  it('shows its column in every row while the answer meets the rule', () => {
    renderGroup(partitions, 'long');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: 'Core hours *' }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue('1000')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2000')).toBeInTheDocument();
  });

  it('leaves its column out while the answer does not', () => {
    renderGroup(partitions, 'short');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(
      screen.queryByRole('columnheader', { name: /Core hours/ }),
    ).toBeNull();
    expect(screen.queryByDisplayValue('1000')).toBeNull();
    expect(screen.getByDisplayValue('LAMMPS')).toBeInTheDocument();
    expect(screen.getByDisplayValue('GROMACS')).toBeInTheDocument();
  });

  it('hides and shows the column in place as the answer changes', () => {
    const form = renderGroup(partitions, 'long');
    answer(form, 'short');
    expect(
      screen.queryByRole('columnheader', { name: /Core hours/ }),
    ).toBeNull();
    answer(form, 'long');
    expect(
      screen.getByRole('columnheader', { name: 'Core hours *' }),
    ).toBeInTheDocument();
    // The cells come back with what they held.
    expect(screen.getByDisplayValue('1000')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2000')).toBeInTheDocument();
  });
});

describe('RepeatingGroupField, a question shown by a top-level answer, in row cards', () => {
  it('shows it in every card while the answer meets the rule', () => {
    renderGroup(allocations, 'long');
    expect(screen.queryByRole('table')).toBeNull();
    ['Row 1', 'Row 2'].forEach((name) =>
      expect(
        within(screen.getByRole('group', { name })).getByLabelText(
          /Core hours/,
        ),
      ).toBeInTheDocument(),
    );
  });

  it('leaves it out of every card while the answer does not', () => {
    renderGroup(allocations, 'short');
    ['Row 1', 'Row 2'].forEach((name) => {
      const card = screen.getByRole('group', { name });
      expect(within(card).queryByLabelText(/Core hours/)).toBeNull();
      expect(within(card).getByLabelText(/Code/)).toBeInTheDocument();
    });
  });

  it('hides and shows it in place as the answer changes', () => {
    const form = renderGroup(allocations, 'short');
    answer(form, 'long');
    expect(
      within(screen.getByRole('group', { name: 'Row 2' })).getByLabelText(
        /Core hours/,
      ),
    ).toHaveValue(2000);
    answer(form, 'short');
    expect(screen.queryByLabelText(/Core hours/)).toBeNull();
  });
});

describe('RepeatingGroupField, the layout of the questions shown', () => {
  // Four short questions overflow a table; three fit it.
  const fourQuestions = [
    code,
    { uuid: 'cores', description: 'Cores', question_type: 'number' },
    { uuid: 'nodes', description: 'Nodes', question_type: 'number' },
    hours,
  ];
  const four: RepeatingGroupQuestion = {
    uuid: 'four',
    children: fourQuestions,
  };

  it('counts only the questions shown', () => {
    expect(fitsTable(fourQuestions)).toBe(false);
    expect(
      fitsTable(getShownChildren(four, checkFor({ duration: 'short' }))),
    ).toBe(true);
    const form = renderGroup(four, 'long');
    expect(screen.queryByRole('table')).toBeNull();
    answer(form, 'short');
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
});

describe('RepeatingGroupField, a hidden required question', () => {
  const blankHours = [{ code: 'LAMMPS' }, { code: 'GROMACS' }];

  it('is required only while shown', () => {
    const form = renderGroup(partitions, 'long', blankHours);
    expect(form().getState().hasValidationErrors).toBe(true);
    answer(form, 'short');
    expect(form().getState().hasValidationErrors).toBe(false);
  });

  it('is not required in a row card either', () => {
    const form = renderGroup(allocations, 'short', blankHours);
    expect(form().getState().hasValidationErrors).toBe(false);
    answer(form, 'long');
    expect(form().getState().hasValidationErrors).toBe(true);
  });

  it('keeps its answers in the rows while hidden', () => {
    const form = renderGroup(partitions, 'short');
    expect(form().getState().values.rows).toEqual(twoRows);
  });
});

describe('isGroupAnswerComplete with a question shown by a top-level answer', () => {
  const rows = [{ code: 'LAMMPS' }, { code: 'GROMACS' }];

  it('does not need the answers of a hidden question', () => {
    expect(
      isGroupAnswerComplete(partitions, rows, checkFor({ duration: 'short' })),
    ).toBe(true);
  });

  it('needs them in every row once it is shown', () => {
    expect(
      isGroupAnswerComplete(partitions, rows, checkFor({ duration: 'long' })),
    ).toBe(false);
    expect(
      isGroupAnswerComplete(
        partitions,
        [{ code: 'LAMMPS', hours: 1 }, { code: 'GROMACS' }],
        checkFor({ duration: 'long' }),
      ),
    ).toBe(false);
    expect(
      isGroupAnswerComplete(
        partitions,
        twoRows,
        checkFor({ duration: 'long' }),
      ),
    ).toBe(true);
  });

  it('needs every question without the top-level answers', () => {
    expect(isGroupAnswerComplete(partitions, rows)).toBe(false);
  });
});

describe('RepeatingGroupAnswer with a question shown by a top-level answer', () => {
  it('leaves out the column the answers hide, with its kept answers', () => {
    renderWithProviders(
      <RepeatingGroupAnswer
        question={partitions}
        rows={twoRows}
        meetsDependencies={checkFor({ duration: 'short' })}
      />,
    );
    expect(screen.queryByText('Core hours')).toBeNull();
    expect(screen.queryByText('1000')).toBeNull();
    expect(screen.getByText('LAMMPS')).toBeInTheDocument();
  });

  it('leaves it out of each row card', () => {
    renderWithProviders(
      <RepeatingGroupAnswer
        question={allocations}
        rows={twoRows}
        meetsDependencies={checkFor({ duration: 'short' })}
      />,
    );
    const card = screen.getByRole('group', { name: 'Row 1' });
    expect(within(card).queryByText('Core hours')).toBeNull();
    expect(within(card).getByText('LAMMPS')).toBeInTheDocument();
  });

  it('shows it while the answers meet the rule', () => {
    renderWithProviders(
      <RepeatingGroupAnswer
        question={partitions}
        rows={twoRows}
        meetsDependencies={checkFor({ duration: 'long' })}
      />,
    );
    expect(screen.getByText('Core hours')).toBeInTheDocument();
    expect(screen.getByText('2000')).toBeInTheDocument();
  });
});
