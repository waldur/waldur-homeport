import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComponentProps } from 'react';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { getOptionField } from './optionFields';
import { OptionsForm } from './OptionsForm';

const CLUSTER = { type: 'cluster', label: 'Cluster', required: true };

const ClusterField = ({ input, size }) => (
  <input {...input} aria-label={`Cluster of ${size}`} />
);

const renderForm = (
  options: Record<string, any>,
  props: Partial<ComponentProps<typeof OptionsForm>> = {},
) => {
  const onSubmit = vi.fn();
  renderWithProviders(
    <Form onSubmit={onSubmit}>
      {({ handleSubmit }) => (
        <form onSubmit={handleSubmit}>
          <OptionsForm
            options={{ order: Object.keys(options), options }}
            {...props}
          />
          <button type="submit">Submit</button>
        </form>
      )}
    </Form>,
  );
  return onSubmit;
};

const submit = () =>
  userEvent.click(screen.getByRole('button', { name: 'Submit' }));

describe('OptionsForm', () => {
  it("shows an app's own field for a type the package has none for", async () => {
    const onSubmit = renderForm(
      { cluster: CLUSTER },
      {
        fields: {
          cluster: (option, key) => ({
            OptionField: ClusterField,
            params: { size: `${key} ${option.type}` },
          }),
        },
      },
    );

    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.type(
      screen.getByLabelText('Cluster of cluster cluster'),
      'c1',
    );
    await submit();
    expect(onSubmit.mock.calls[0][0]).toEqual({
      attributes: { cluster: 'c1' },
    });
  });

  it.each([
    [undefined, false],
    [true, true],
  ])(
    "checks Required along with a field's own check when withFormRules is %s",
    async (withFormRules, held) => {
      const onSubmit = renderForm(
        { cluster: CLUSTER },
        {
          fields: {
            cluster: () => ({
              OptionField: ClusterField,
              params: { validate: () => undefined },
              withFormRules,
            }),
          },
        },
      );
      await submit();
      expect(onSubmit).toHaveBeenCalledTimes(held ? 0 : 1);
    },
  );

  it('tells the caller of an option nobody has a field for', async () => {
    const renderUnsupported = vi.fn((option) => (
      <a href="/portal">Edit {option.label} in portal</a>
    ));
    const onSubmit = renderForm(
      { name: { type: 'string', label: 'Name' }, cluster: CLUSTER },
      { renderUnsupported },
    );

    expect(renderUnsupported).toHaveBeenCalledWith(CLUSTER, 'cluster');
    expect(
      screen.getByRole('link', { name: 'Edit Cluster in portal' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    // It has no input here, so it cannot hold the form back.
    await submit();
    expect(onSubmit).toHaveBeenCalled();
  });

  it('shows a line of text when the caller does not ask to be told', () => {
    renderForm({ cluster: CLUSTER });
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });

  it('leaves out the types the form does not ask for', () => {
    renderForm(
      { name: { type: 'string', label: 'Name' }, cluster: CLUSTER },
      { omittedTypes: ['cluster'], renderUnsupported: () => 'unsupported' },
    );
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.queryByText('Cluster')).not.toBeInTheDocument();
    expect(screen.queryByText('unsupported')).not.toBeInTheDocument();
  });
});

describe('getOptionField', () => {
  it.each([
    'string',
    'text',
    'html_text',
    'money',
    'integer',
    'boolean',
    'select_string',
    'select_string_multi',
    'date',
    'time',
    'conditional_cascade',
    'component_multiplier',
    'component_formula',
    'component_sum',
    'cidr',
  ])('has a field for %s', (type) => {
    expect(getOptionField({ type, choices: [] }, 'option')).not.toBeNull();
  });

  it('has none for a type it does not know', () => {
    expect(getOptionField({ type: 'cluster' }, 'option')).toBeNull();
    // Not a type, though every object has it.
    expect(getOptionField({ type: 'toString' }, 'option')).toBeNull();
  });
});
