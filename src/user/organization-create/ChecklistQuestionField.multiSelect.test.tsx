import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form, useFormState } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { ChecklistQuestionField } from './ChecklistQuestionField';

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

vi.mock('waldur-projects', async (importOriginal) => ({
  ...(await importOriginal<typeof import('waldur-projects')>()),
  useQuestionNumberValidator: vi.fn(),
}));

const FormValues = () => {
  const { values } = useFormState();
  return <span data-testid="values" data-values={JSON.stringify(values)} />;
};

const formValues = () =>
  JSON.parse(screen.getByTestId('values').getAttribute('data-values'));

const question = {
  uuid: 'q1',
  question_type: 'multi_select',
  description: 'Fields of science',
  question_options: [
    { uuid: 'o1', label: 'First' },
    { uuid: 'o2', label: 'Second' },
  ],
};

const renderField = (initialValues = {}) =>
  render(
    <Form
      onSubmit={() => {}}
      initialValues={initialValues}
      render={() => (
        <>
          <ChecklistQuestionField question={question as any} />
          <FormValues />
        </>
      )}
    />,
  );

describe('a multi-select question on the onboarding form', () => {
  it('keeps its menu open for several picks', async () => {
    const user = userEvent.setup();
    renderField();
    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Enter}');

    expect(Object.values(formValues()).flat()).toEqual(['o1']);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{ArrowDown}{Enter}');

    expect(Object.values(formValues()).flat()).toEqual(['o1', 'o2']);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('closes its menu when the page scrolls', async () => {
    const user = userEvent.setup();
    renderField();
    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    fireEvent.scroll(document);

    await waitFor(() =>
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument(),
    );
  });
});
