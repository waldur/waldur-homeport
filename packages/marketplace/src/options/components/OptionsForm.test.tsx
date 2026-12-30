import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComponentProps } from 'react';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { getOptionField, getUnsupportedOptions } from './optionFields';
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

  it('shows a line of text for an option nobody has a field for', () => {
    renderForm({ cluster: CLUSTER });
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });

  it('leaves out the types the form does not ask for', () => {
    renderForm(
      { name: { type: 'string', label: 'Name' }, cluster: CLUSTER },
      { omittedTypes: ['cluster'] },
    );
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.queryByText('Cluster')).not.toBeInTheDocument();
  });
});

describe('getUnsupportedOptions', () => {
  const options = {
    order: ['name', 'cluster', 'gone'],
    options: { name: { type: 'string', label: 'Name' }, cluster: CLUSTER },
  } as any;

  it('names the options nobody has a field for', () => {
    expect(getUnsupportedOptions(options)).toEqual([
      { key: 'cluster', label: 'Cluster' },
    ]);
  });

  it('leaves out those the app has a field for or does not ask for', () => {
    const fields = {
      cluster: () => ({ OptionField: ClusterField, params: {} }),
    };
    expect(getUnsupportedOptions(options, { fields })).toEqual([]);
    expect(
      getUnsupportedOptions(options, { omittedTypes: ['cluster'] }),
    ).toEqual([]);
    expect(getUnsupportedOptions(null)).toEqual([]);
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
