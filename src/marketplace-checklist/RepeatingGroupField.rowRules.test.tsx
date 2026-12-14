import { act, screen, within } from '@testing-library/react';
import { FormApi } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import {
  breaksGroupRules,
  getDependencyCheck,
  getRowShownChildren,
  getShownChildren,
  isGroupAnswerComplete,
  RepeatingGroupField,
  RepeatingGroupQuestion,
} from 'waldur-projects';

import { renderWithProviders } from '@/test/harness';

import { RepeatingGroupAnswer } from './RepeatingGroupAnswer';

// "GPU model" is asked only in a row whose kind is GPU, as "Other: specify"
// is asked only where the type is Other.
const code = {
  uuid: 'code',
  description: 'Code',
  question_type: 'text_input',
  required: true,
};
const kind = {
  uuid: 'kind',
  description: 'Kind',
  question_type: 'single_select',
  question_options: [
    { uuid: 'gpu', label: 'GPU' },
    { uuid: 'cpu', label: 'CPU' },
  ],
};
const model = {
  uuid: 'model',
  description: 'GPU model',
  question_type: 'text_input',
  required: true,
  dependencies_info: {
    logic: 'and' as const,
    conditions: [
      {
        question_uuid: 'kind',
        question_description: 'Kind',
        operator: 'in',
        required_value: ['gpu'],
      },
    ],
  },
};
const notes = {
  uuid: 'notes',
  description: 'Notes',
  question_type: 'text_area',
};

const codes: RepeatingGroupQuestion = {
  uuid: 'codes',
  required: true,
  children: [code, kind, model],
};
// A text area rules out the table: a card per row.
const cards: RepeatingGroupQuestion = {
  ...codes,
  children: [code, kind, model, notes],
};

const gpuRow = { code: 'LAMMPS', kind: ['gpu'], model: 'A100' };
const cpuRow = { code: 'GROMACS', kind: ['cpu'] };

const renderGroup = (
  question: RepeatingGroupQuestion,
  rows: Record<string, unknown>[],
) => {
  let formApi: FormApi<any>;
  renderWithProviders(
    <Form
      onSubmit={() => undefined}
      mutators={{ ...arrayMutators }}
      initialValues={{ rows }}
      render={({ form }) => {
        formApi = form;
        return <RepeatingGroupField question={question} name="rows" />;
      }}
    />,
  );
  return () => formApi;
};

const uuids = (children: { uuid: string }[]) =>
  children.map((child) => child.uuid);

describe('A question of a group shown by an answer of its own row', () => {
  it('is shown in the rows whose answer meets the rule only', () => {
    expect(uuids(getRowShownChildren(codes, gpuRow))).toEqual([
      'code',
      'kind',
      'model',
    ]);
    expect(uuids(getRowShownChildren(codes, cpuRow))).toEqual(['code', 'kind']);
    expect(uuids(getRowShownChildren(codes, {}))).toEqual(['code', 'kind']);
  });

  it('counts as shown for the group, in some row if not in all', () => {
    expect(uuids(getShownChildren(codes))).toEqual(['code', 'kind', 'model']);
  });

  it('is hidden with the question its rule names', () => {
    // Kind is shown only for an HPC project; the form says it is not one.
    const hpcOnly = {
      ...kind,
      dependencies_info: {
        logic: 'and' as const,
        conditions: [
          {
            question_uuid: 'hpc',
            question_description: 'HPC project',
            operator: 'equals',
            required_value: true,
          },
        ],
      },
    };
    const group = { ...codes, children: [code, hpcOnly, model] };
    const check = getDependencyCheck(
      [{ uuid: 'hpc', description: 'HPC project' }],
      (question) => question.uuid,
      { hpc: false },
    );
    expect(uuids(getRowShownChildren(group, gpuRow, check))).toEqual(['code']);
    expect(uuids(getShownChildren(group, check))).toEqual(['code']);
  });

  it('is required only in the rows that show it', () => {
    expect(isGroupAnswerComplete(codes, [gpuRow, cpuRow])).toBe(true);
    expect(
      isGroupAnswerComplete(codes, [{ ...gpuRow, model: '' }, cpuRow]),
    ).toBe(false);
  });

  it('keeps the rules across rows to the rows that show it', () => {
    // Rules name their columns by UUID in hex, as the API does.
    const hex = 'a1'.padEnd(32, '0');
    const unique = {
      ...codes,
      children: [code, kind, { ...model, uuid: hex }],
      unique_columns: [hex],
    };
    const gpu = { ...gpuRow, [hex]: 'A100' };
    const kept = { ...cpuRow, [hex]: 'A100' };
    expect(breaksGroupRules(unique, [gpu, kept])).toBe(false);
    expect(breaksGroupRules(unique, [gpu, { ...gpu }])).toBe(true);
  });
});

describe('RepeatingGroupField, a question shown by its own row, in a table', () => {
  it('asks it only in the rows that show it', () => {
    renderGroup(codes, [gpuRow, cpuRow]);
    expect(
      screen.getByRole('columnheader', { name: 'GPU model *' }),
    ).toBeInTheDocument();
    const [, gpu, cpu] = screen.getAllByRole('row');
    expect(within(gpu).getByDisplayValue('A100')).toBeInTheDocument();
    expect(within(cpu).queryByLabelText('GPU model')).toBeNull();
  });

  it('leaves its column out while no row shows it', () => {
    renderGroup(codes, [cpuRow]);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(
      screen.queryByRole('columnheader', { name: /GPU model/ }),
    ).toBeNull();
  });
});

describe('RepeatingGroupField, a question shown by its own row, in cards', () => {
  it('asks it only in the cards that show it', () => {
    renderGroup(cards, [gpuRow, cpuRow]);
    expect(screen.queryByRole('table')).toBeNull();
    expect(
      within(screen.getByRole('group', { name: 'Row 1' })).getByLabelText(
        /GPU model/,
      ),
    ).toHaveValue('A100');
    expect(
      within(screen.getByRole('group', { name: 'Row 2' })).queryByLabelText(
        /GPU model/,
      ),
    ).toBeNull();
  });

  it('drops its answer once the row hides it', () => {
    const form = renderGroup(cards, [gpuRow, cpuRow]);
    act(() => {
      form().change('rows[0].kind', ['cpu']);
    });
    expect(form().getState().values.rows[0].model).toBeUndefined();
    act(() => {
      form().change('rows[0].kind', ['gpu']);
    });
    expect(
      within(screen.getByRole('group', { name: 'Row 1' })).getByLabelText(
        /GPU model/,
      ),
    ).toHaveValue('');
  });

  it('keeps its answer when a top-level answer hides it', () => {
    // "GPU model" is asked when compute is needed, or in a GPU row: turning
    // "Needs compute" off hides it in the CPU row, but the row is unchanged.
    const needs = {
      uuid: 'needs',
      description: 'Needs compute',
      question_type: 'boolean',
    };
    const either: RepeatingGroupQuestion = {
      ...cards,
      children: [
        code,
        kind,
        {
          ...model,
          dependencies_info: {
            logic: 'or' as const,
            conditions: [
              ...model.dependencies_info.conditions,
              {
                question_uuid: 'needs',
                question_description: 'Needs compute',
                operator: 'equals',
                required_value: true,
              },
            ],
          },
        },
        notes,
      ],
    };
    let formApi: FormApi<any>;
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        mutators={{ ...arrayMutators }}
        initialValues={{
          compliance_needs: true,
          rows: [{ ...cpuRow, model: 'H100' }],
        }}
        render={({ form, values }) => {
          formApi = form;
          return (
            <RepeatingGroupField
              question={either}
              name="rows"
              meetsDependencies={getDependencyCheck(
                [needs],
                (question) => `compliance_${question.uuid}`,
                values,
              )}
            />
          );
        }}
      />,
    );
    const row = () => screen.getByRole('group', { name: 'Row 1' });
    expect(within(row()).getByLabelText(/GPU model/)).toHaveValue('H100');
    act(() => {
      formApi.change('compliance_needs', false);
    });
    expect(within(row()).queryByLabelText(/GPU model/)).toBeNull();
    act(() => {
      formApi.change('compliance_needs', true);
    });
    expect(within(row()).getByLabelText(/GPU model/)).toHaveValue('H100');
    expect(formApi.getState().values.rows[0].model).toBe('H100');
  });

  it('keeps an answer stored in a row that already hides it', () => {
    const form = renderGroup(cards, [{ ...cpuRow, model: 'A100' }]);
    expect(form().getState().values.rows[0].model).toBe('A100');
    expect(form().getState().dirty).toBe(false);
  });
});

describe('RepeatingGroupAnswer, a question shown by its own row', () => {
  it('shows its answer only in the rows that show it', () => {
    renderWithProviders(
      <RepeatingGroupAnswer
        question={codes}
        rows={[gpuRow, { ...cpuRow, model: 'H100' }]}
      />,
    );
    expect(screen.getByText('A100')).toBeInTheDocument();
    expect(screen.queryByText('H100')).toBeNull();
  });
});
