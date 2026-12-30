import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import arrayMutators from 'final-form-arrays';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import {
  getDependencyCheck,
  getRowRequiredChildren,
  isGroupAnswerComplete,
  isRequiredNow,
  RepeatingGroupField,
  RepeatingGroupQuestion,
} from 'waldur-projects';

import { renderWithProviders } from '@/test/harness';

const fieldNameOf = (question: { uuid: string }) => question.uuid;

// Funding is asked only of a long project; its source is required while
// there is funding.
const duration = { uuid: 'duration', description: 'Project duration' };
const funded = {
  uuid: 'funded',
  description: 'Funded?',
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
const source = {
  uuid: 'source',
  description: 'Funding source',
  required_when_question: 'funded',
  required_when_operator: 'equals',
  required_when_value: true,
};
const topLevel = [duration, funded, source];
const checkFor = (values: Record<string, unknown>) =>
  getDependencyCheck(topLevel, fieldNameOf, values);

describe('isRequiredNow', () => {
  it('requires the question while the answer it names meets the condition', () => {
    expect(
      isRequiredNow(source, checkFor({ duration: 'long', funded: true })),
    ).toBe(true);
    expect(
      isRequiredNow(source, checkFor({ duration: 'long', funded: false })),
    ).toBe(false);
  });

  it('does not require it while the question it names is hidden', () => {
    expect(
      isRequiredNow(source, checkFor({ duration: 'short', funded: true })),
    ).toBe(false);
  });

  it('requires a question required always, and nothing without a check', () => {
    expect(isRequiredNow({ required: true })).toBe(true);
    expect(isRequiredNow(source)).toBe(false);
  });
});

// A row names its role; one of "other" must say which.
const role = {
  uuid: 'role',
  description: 'Role',
  question_type: 'text_input',
  required: true,
};
const other = {
  uuid: 'other',
  description: 'Other role',
  question_type: 'text_input',
  required_when_question: 'role',
  required_when_operator: 'contains',
  required_when_value: 'other',
};
// Hours are required in every row of a funded project.
const hours = {
  uuid: 'hours',
  description: 'Hours',
  question_type: 'number',
  required_when_question: 'funded',
  required_when_operator: 'equals',
  required_when_value: true,
};
const team: RepeatingGroupQuestion = {
  uuid: 'team',
  required: true,
  children: [role, other, hours],
};
const uuids = (children: { uuid: string }[]) => children.map((c) => c.uuid);

describe('a conditionally required question of a repeating group', () => {
  it('is required in a row whose own answer meets the condition', () => {
    const check = checkFor({ duration: 'short' });
    expect(
      uuids(getRowRequiredChildren(team, { role: 'other' }, check)),
    ).toEqual(['role', 'other']);
    expect(uuids(getRowRequiredChildren(team, { role: 'PI' }, check))).toEqual([
      'role',
    ]);
  });

  it("is required in every row by the form's own answer", () => {
    const check = checkFor({ duration: 'long', funded: true });
    expect(uuids(getRowRequiredChildren(team, { role: 'PI' }, check))).toEqual([
      'role',
      'hours',
    ]);
  });

  it('leaves the rows unfinished until each row answers what it requires', () => {
    const check = checkFor({ duration: 'short' });
    expect(
      isGroupAnswerComplete(team, [{ role: 'PI' }, { role: 'other' }], check),
    ).toBe(false);
    expect(
      isGroupAnswerComplete(
        team,
        [{ role: 'PI' }, { role: 'other', other: 'Mentor' }],
        check,
      ),
    ).toBe(true);
  });

  it('asks for the question only in the rows that require it', async () => {
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        mutators={{ ...arrayMutators }}
        initialValues={{
          duration: 'short',
          rows: [{ role: 'PI' }, { role: 'other' }],
        }}
        render={({ handleSubmit, values }) => (
          <form onSubmit={handleSubmit}>
            <RepeatingGroupField
              question={{
                ...team,
                // A text area lays the rows out as cards, each labelled.
                children: [role, { ...other, question_type: 'text_area' }],
              }}
              name="rows"
              meetsDependencies={checkFor(values)}
            />
            <button type="submit">Submit</button>
          </form>
        )}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

    const [first, second] = await screen.findAllByRole('group', {
      name: /Row/,
    });
    expect(
      await within(second).findByText('This field is required.'),
    ).toBeInTheDocument();
    expect(
      within(first).queryByText('This field is required.'),
    ).not.toBeInTheDocument();
  });

  it('follows the row as its answer changes', async () => {
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        mutators={{ ...arrayMutators }}
        initialValues={{ duration: 'short', rows: [{ role: 'PI' }] }}
        render={({ handleSubmit, values }) => (
          <form onSubmit={handleSubmit}>
            <RepeatingGroupField
              question={{
                ...team,
                children: [role, { ...other, question_type: 'text_area' }],
              }}
              name="rows"
              meetsDependencies={checkFor(values)}
            />
          </form>
        )}
      />,
    );
    // The respondent passes the cell by, then picks the role.
    await userEvent.click(
      await screen.findByRole('textbox', { name: 'Other role' }),
    );
    const roleInput = screen.getByRole('textbox', { name: 'Role' });
    await userEvent.click(roleInput);
    expect(
      screen.queryByText('This field is required.'),
    ).not.toBeInTheDocument();

    await userEvent.clear(roleInput);
    await userEvent.type(roleInput, 'other');
    expect(
      await screen.findByText('This field is required.'),
    ).toBeInTheDocument();

    await userEvent.clear(roleInput);
    await userEvent.type(roleInput, 'PI');
    expect(
      screen.queryByText('This field is required.'),
    ).not.toBeInTheDocument();
  });

  it("follows the form's own answer as it changes", async () => {
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        mutators={{ ...arrayMutators }}
        initialValues={{
          duration: 'long',
          funded: false,
          rows: [{ role: 'PI' }],
        }}
        render={({ handleSubmit, values, form }) => (
          <form onSubmit={handleSubmit}>
            <button type="button" onClick={() => form.change('funded', true)}>
              Funded
            </button>
            <RepeatingGroupField
              question={{
                ...team,
                children: [role, { ...hours, question_type: 'text_area' }],
              }}
              name="rows"
              meetsDependencies={checkFor(values)}
            />
          </form>
        )}
      />,
    );
    // The respondent passes the cell by, then the project gets funding.
    await userEvent.click(
      await screen.findByRole('textbox', { name: 'Hours' }),
    );
    await userEvent.click(screen.getByRole('textbox', { name: 'Role' }));
    expect(
      screen.queryByText('This field is required.'),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Funded' }));
    expect(
      await screen.findByText('This field is required.'),
    ).toBeInTheDocument();
  });
});
