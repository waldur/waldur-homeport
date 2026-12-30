import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import arrayMutators from 'final-form-arrays';
import { Form, useFormState } from 'react-final-form';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';
import type { QuestionTypeEnum } from 'waldur-js-client';

import { configureApiClient } from 'waldur-api-client';

import { renderWithProviders } from '@/test/harness';

import { ChecklistQuestionInput } from './ChecklistQuestionInput';
import { ProposalComplianceStepExpanded } from './ProposalComplianceStepExpanded';

// The shared date mock is a bare <input>; here the date field must be told
// apart from a text box.
vi.mock('../../../../packages/form/src/DateField', () => ({
  DateField: ({ input }) => (
    <div data-testid="date-field" data-value={input.value} />
  ),
}));

/**
 * The input each question type is answered in on the proposal form. Keyed by
 * every QuestionTypeEnum value: a type the API gains and this list lacks
 * fails the type check, so it cannot quietly fall back to a text box. Titles,
 * instructions and sections take no answer, so they have no input.
 */
const DEDICATED_INPUT: Record<QuestionTypeEnum, string | null> = {
  boolean: '[data-slot="select"]',
  confirmation: 'input[type="checkbox"]',
  single_select: '[data-slot="select"]',
  multi_select: '[data-slot="select"]',
  text_input: 'input[type="text"]',
  text_area: 'textarea',
  number: 'input[type="number"]',
  date: '[data-testid="date-field"]',
  file: 'input[type="file"]',
  multiple_files: 'input[type="file"]',
  phone_number: 'input[type="tel"]',
  year: 'input[type="number"]',
  email: 'input[type="email"]',
  url: 'input[type="url"]',
  country: '[data-slot="select"]',
  rating: 'input[type="number"]',
  datetime: '[data-slot="date-picker"]',
  likert: 'input[type="radio"]',
  rich_text: '[data-testid="markdown-editor"]',
  repeating_group: 'button',
  title: null,
  instructions: null,
  section: null,
};

// A plain text box: not the search box of a select, nor a date picker's.
const PLAIN_TEXT_BOX =
  'input[type="text"]:not([role="combobox"]):not([data-slot="date-picker-input"])';

const question = (overrides) => ({
  uuid: 'q1',
  description: 'Question',
  required: false,
  dependencies_info: null,
  question_options: [{ uuid: 'o1', label: 'Option' }],
  children: [],
  ...overrides,
});

const FormValues = () => {
  const { values, hasValidationErrors } = useFormState();
  return (
    <span
      data-testid="values"
      data-invalid={String(hasValidationErrors)}
      data-values={JSON.stringify(values)}
    />
  );
};

const renderQuestions = (questions, initialValues = {}) => {
  vi.mocked(sdk.proposalProposalsChecklistRetrieve).mockResolvedValue({
    data: { questions },
  } as any);
  return renderWithProviders(
    <Form
      onSubmit={vi.fn()}
      mutators={{ ...arrayMutators }}
      initialValues={initialValues}
      render={({ values }) => (
        <>
          <ProposalComplianceStepExpanded
            id="step-compliance"
            params={{ proposal: { uuid: 'p1' }, values, isOpen: true }}
          />
          <FormValues />
        </>
      )}
    />,
  );
};

const formValues = () =>
  JSON.parse(screen.getByTestId('values').getAttribute('data-values'));

describe('a checklist question on the proposal form', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(Object.entries(DEDICATED_INPUT).filter(([, selector]) => selector))(
    'answers a %s question in its own input, not a text box',
    async (question_type, selector) => {
      const { container } = renderQuestions([question({ question_type })]);
      await screen.findByText('Question');
      // The kind of control is what is checked, which no role tells apart
      // (a date picker's box, a select's search box, a plain text box). The
      // rich text editor loads when first shown.
      await waitFor(() =>
        // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
        expect(container.querySelector(selector)).not.toBeNull(),
      );
      if (question_type !== 'text_input') {
        // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
        expect(container.querySelectorAll(PLAIN_TEXT_BOX)).toHaveLength(0);
      }
    },
  );

  it.each(['title', 'instructions', 'section'])(
    'shows a %s as text, with nothing to answer',
    async (question_type) => {
      // A section shows only with something under its heading.
      renderQuestions([question({ question_type, user_guidance: 'Help' })]);
      await screen.findByText('Question');
      for (const role of ['textbox', 'combobox', 'spinbutton', 'radio']) {
        expect(screen.queryByRole(role)).not.toBeInTheDocument();
      }
    },
  );

  it('asks a boolean question Yes or No, and leaves it unanswered until then', async () => {
    renderQuestions([question({ question_type: 'boolean', required: true })]);
    await screen.findByText('Question');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(formValues().compliance_q1).toBeUndefined();
  });

  it('keeps a saved single select answer as the API holds it', async () => {
    renderQuestions([question({ question_type: 'single_select' })], {
      compliance_q1: ['o1'],
    });
    expect(await screen.findByText('Option')).toBeInTheDocument();
    expect(formValues().compliance_q1).toEqual(['o1']);
  });

  it('loads saved answers of every type unchanged', async () => {
    const saved = {
      compliance_phone: '+372 5555 5555',
      compliance_email: 'a@example.com',
      compliance_url: 'https://example.com',
      compliance_country: 'EE',
      compliance_year: 2024,
      compliance_likert: 3,
      compliance_datetime: '2026-01-02T03:04:00.000+02:00',
      compliance_rating: 4,
      compliance_rich: '* item',
    };
    renderQuestions(
      [
        question({ uuid: 'phone', question_type: 'phone_number' }),
        question({ uuid: 'email', question_type: 'email' }),
        question({ uuid: 'url', question_type: 'url' }),
        question({ uuid: 'country', question_type: 'country' }),
        question({ uuid: 'year', question_type: 'year' }),
        question({ uuid: 'likert', question_type: 'likert' }),
        question({ uuid: 'datetime', question_type: 'datetime' }),
        question({ uuid: 'rating', question_type: 'rating' }),
        question({ uuid: 'rich', question_type: 'rich_text' }),
      ],
      saved,
    );
    await screen.findAllByText('Question');
    expect(formValues()).toEqual(saved);
  });
});

describe('a confirmation on the proposal form', () => {
  beforeEach(() => vi.clearAllMocks());

  it('is a checkbox named by its statement', async () => {
    renderQuestions([
      question({ question_type: 'confirmation', required: true }),
    ]);
    const box = await screen.findByRole('checkbox', { name: 'Question' });
    expect(box).not.toBeChecked();
    expect(box).toHaveAttribute('aria-required', 'true');
    expect(screen.getAllByText('Question')).toHaveLength(1);
    await userEvent.click(box);
    expect(formValues().compliance_q1).toBe(true);
    await userEvent.click(box);
    expect(formValues().compliance_q1).toBe(false);
  });
});

describe('a year or rating answer on the proposal form', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(['year', 'rating'])('keeps a typed %s as a number', async (type) => {
    renderQuestions([question({ question_type: type })]);
    const input = await screen.findByRole('spinbutton');
    await userEvent.type(input, '2025');
    expect(formValues().compliance_q1).toBe(2025);
  });
});

describe('a number question with a step on the proposal form', () => {
  beforeEach(() => vi.clearAllMocks());

  const stepped = question({
    question_type: 'number',
    min_value: '0.0000',
    max_value: '10.0000',
    step_value: '0.5000',
  });

  it("moves its box's carets by the step", async () => {
    renderQuestions([stepped]);
    expect(await screen.findByRole('spinbutton')).toHaveAttribute(
      'step',
      '0.5',
    );
  });

  it("counts its box's steps from the question's minimum", async () => {
    // The browser counts a step from `min`: without it 3 on 1-10 in steps of
    // 2 would be refused by the box, though the backend takes it.
    renderQuestions([
      question({
        question_type: 'number',
        min_value: '1.0000',
        max_value: '10.0000',
        step_value: '2.0000',
      }),
    ]);
    const box = await screen.findByRole('spinbutton');
    expect(box).toHaveAttribute('step', '2');
    expect(box).toHaveAttribute('min', '1');
    expect(box).toHaveAttribute('max', '10');
  });

  it('refuses an answer off the step, naming it', async () => {
    renderQuestions([stepped]);
    await userEvent.type(await screen.findByRole('spinbutton'), '4.3');
    await userEvent.tab();
    expect(
      await screen.findByText('Must be a number in steps of 0.5.'),
    ).toBeInTheDocument();
  });
});

describe('a rating question on the proposal form', () => {
  beforeEach(() => vi.clearAllMocks());

  const rated = (extra = {}) =>
    question({
      question_type: 'rating',
      description: 'Excellence',
      min_value: '1.0000',
      max_value: '5.0000',
      step_value: null,
      ...extra,
    });

  it("is a radio group named by the question's label", async () => {
    renderQuestions([rated({ required: true })]);
    const group = await screen.findByRole('radiogroup');
    expect(group).toHaveAccessibleName(/^Excellence/);
    expect(group).toHaveAttribute('aria-required', 'true');
  });

  it('is described by the error under a saved score off its scale', async () => {
    renderQuestions([rated()], { compliance_q1: 7 });
    expect(
      await screen.findByText('Must be between 1 and 5.'),
    ).toBeInTheDocument();
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-invalid', 'true');
    expect(group).toHaveAccessibleDescription(
      'Must be between 1 and 5. Score given: 7',
    );
  });

  it('clears an optional score to no answer', async () => {
    renderQuestions([rated()], { compliance_q1: 3 });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Clear score' }),
    );
    expect(formValues().compliance_q1 ?? null).toBeNull();
    expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
  });
});

describe('a number question with limits on the proposal form', () => {
  beforeEach(() => vi.clearAllMocks());

  const limited = question({
    question_type: 'number',
    required: true,
    min_value: '1000.0000',
    max_value: '100000.0000',
  });

  it('states the limits with the field', async () => {
    renderQuestions([limited]);
    expect(
      await screen.findByText('Between 1000 and 100000'),
    ).toBeInTheDocument();
  });

  it('names the limits under an answer outside them, and the form is invalid', async () => {
    renderQuestions([limited]);
    const input = await screen.findByRole('spinbutton');
    await userEvent.type(input, '1000000');
    await userEvent.tab();

    expect(
      await screen.findByText('Must be between 1000 and 100000.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('values')).toHaveAttribute(
      'data-invalid',
      'true',
    );
    expect(formValues().compliance_q1).toBe(1000000);
  });

  it('puts the error in place of the limits', async () => {
    renderQuestions([limited]);
    await userEvent.type(await screen.findByRole('spinbutton'), '5');
    await userEvent.tab();

    await screen.findByText('Must be between 1000 and 100000.');
    expect(screen.queryByText('Between 1000 and 100000')).toBeNull();
  });

  it('shows a saved answer outside the limits as invalid at once', async () => {
    renderQuestions([limited], { compliance_q1: 5 });
    expect(
      await screen.findByText('Must be between 1000 and 100000.'),
    ).toBeInTheDocument();
  });

  it('takes an answer within them', async () => {
    renderQuestions([limited]);
    const input = await screen.findByRole('spinbutton');
    await userEvent.type(input, '5000');
    await userEvent.tab();
    await waitFor(() =>
      expect(screen.getByTestId('values')).toHaveAttribute(
        'data-invalid',
        'false',
      ),
    );
    expect(
      screen.queryByText('Must be between 1000 and 100000.'),
    ).not.toBeInTheDocument();
  });

  it('does not count a required number left empty as invalid: a draft may leave it out', async () => {
    renderQuestions([limited]);
    await screen.findByRole('spinbutton');
    expect(screen.getByTestId('values')).toHaveAttribute(
      'data-invalid',
      'false',
    );
  });
});

describe('a phone number question on the proposal form', () => {
  beforeEach(() => vi.clearAllMocks());

  const phone = question({ question_type: 'phone_number', required: true });

  it('refuses a number with no country code under the field', async () => {
    renderQuestions([phone]);
    const input = await screen.findByRole('textbox');
    await userEvent.type(input, '5555 12');
    await userEvent.tab();

    expect(
      await screen.findByText('Choose a country code and enter the number.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('values')).toHaveAttribute(
      'data-invalid',
      'true',
    );
  });

  it('does not count a required phone number left empty as invalid', async () => {
    renderQuestions([phone]);
    await screen.findByRole('textbox');
    expect(screen.getByTestId('values')).toHaveAttribute(
      'data-invalid',
      'false',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('a repeating group refused by the backend', () => {
  it("shows the group's own error under it until the rows change", async () => {
    const share = 'f0e1d2c3b4a5968778695a4b3c2d1e0f';
    const group = question({
      uuid: 'g1',
      description: 'Technologies',
      question_type: 'repeating_group',
      max_items: 5,
      column_totals: [{ question: share, max: 100 }],
      children: [
        { uuid: share, description: 'Share (%)', question_type: 'number' },
      ],
    });
    const message =
      'Technologies: “Share (%)” adds up to 140 over the rows; at most 100 is allowed.';
    renderWithProviders(
      <Form
        // The answers sent are refused as one: the group's message lands on
        // its field (complianceErrorsByField).
        onSubmit={() => ({ compliance_g1: [message] })}
        mutators={{ ...arrayMutators }}
        initialValues={{
          compliance_g1: [{ [share]: 70 }, { [share]: 70 }],
        }}
        render={({ handleSubmit }) => (
          <form onSubmit={handleSubmit}>
            <ChecklistQuestionInput question={group} name="compliance_g1" />
            <button type="submit">Save</button>
          </form>
        )}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
});

describe('a rich text answer the viewer may not change', () => {
  const PIXEL = 'https://tracker.example/p.png?id=42';
  const cell = 'c0ffee00c0ffee00c0ffee00c0ffee00';
  const group = question({
    uuid: 'g1',
    description: 'Work packages',
    question_type: 'repeating_group',
    max_items: 5,
    children: [{ uuid: cell, description: 'Plan', question_type: 'rich_text' }],
  });
  const renderInput = (q, initialValues, disabled: boolean) =>
    renderWithProviders(
      <Form
        onSubmit={vi.fn()}
        mutators={{ ...arrayMutators }}
        initialValues={initialValues}
        render={() => (
          <ChecklistQuestionInput
            question={q}
            name="compliance_q"
            disabled={disabled}
          />
        )}
      />,
    );

  it("shows a group cell's image from another site as a link, not the editor", async () => {
    const { container } = renderInput(
      group,
      { compliance_q: [{ [cell]: `**Plan** ![chart](${PIXEL})` }] },
      true,
    );
    expect(await screen.findByRole('link', { name: 'chart' })).toHaveAttribute(
      'href',
      PIXEL,
    );
    expect(screen.getByText('Plan', { selector: 'strong' })).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.querySelector(DEDICATED_INPUT.rich_text)).toBeNull();
  });

  it('shows a question of its own the same way', async () => {
    renderInput(
      question({ uuid: 'q', question_type: 'rich_text' }),
      { compliance_q: `![chart](${PIXEL})` },
      true,
    );
    expect(await screen.findByRole('link', { name: 'chart' })).toHaveAttribute(
      'href',
      PIXEL,
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('names a cell by its question', async () => {
    renderInput(group, { compliance_q: [{ [cell]: 'Text' }] }, true);
    expect(
      await screen.findByRole('group', { name: 'Plan' }),
    ).toHaveTextContent('Text');
  });

  it('names a question of its own by its label', async () => {
    renderInput(
      question({
        uuid: 'q',
        description: 'Summary',
        question_type: 'rich_text',
      }),
      { compliance_q: 'Text' },
      true,
    );
    expect(
      await screen.findByRole('group', { name: 'Summary' }),
    ).toHaveTextContent('Text');
  });

  describe("with the API's address known", () => {
    beforeEach(() =>
      configureApiClient({ apiEndpoint: 'https://api.example.org/' }),
    );
    // Back to unconfigured, as the other tests run.
    afterEach(() => configureApiClient(undefined as any));

    it("shows an image on the API's origin, and links one elsewhere", async () => {
      const upload = 'https://api.example.org/media/plan.png';
      renderInput(
        question({ uuid: 'q', question_type: 'rich_text' }),
        { compliance_q: `![plan](${upload}) ![chart](${PIXEL})` },
        true,
      );
      expect(await screen.findByRole('img', { name: 'plan' })).toHaveAttribute(
        'src',
        upload,
      );
      expect(screen.getByRole('link', { name: 'chart' })).toHaveAttribute(
        'href',
        PIXEL,
      );
    });
  });

  it('keeps the editor in a cell the viewer may change', async () => {
    const { container } = renderInput(
      group,
      { compliance_q: [{ [cell]: 'Plan' }] },
      false,
    );
    await waitFor(() =>
      // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
      expect(container.querySelector(DEDICATED_INPUT.rich_text)).not.toBeNull(),
    );
  });
});
