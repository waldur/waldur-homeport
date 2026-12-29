import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { fetchOpenstackOptions } from './fetchOpenstackOptions';
import { getComponentAndParams, OptionsForm } from './OptionsForm';

vi.mock('./fetchOpenstackOptions', () => ({
  fetchOpenstackOptions: vi.fn(),
}));

vi.mock(
  'waldur-marketplace/src/options/components/ConditionalCascadeField',
  () => ({
    ConditionalCascadeField: () => (
      <div data-testid="mock-conditional-cascade" />
    ),
  }),
);

vi.mock(
  'waldur-marketplace/src/options/components/ComponentMultiplierField',
  () => ({
    ComponentMultiplierField: () => (
      <div data-testid="mock-component-multiplier" />
    ),
  }),
);

vi.mock('./K8sClusterConfigurationForm', () => ({
  K8sClusterConfigurationForm: ({ field }) => (
    <div data-testid={`mock-k8s-${field.type}`} />
  ),
}));

describe('OptionsForm Integration', () => {
  const renderForm = (options: any, initialValues = {}, formProps = {}) => {
    return renderWithProviders(
      <Form
        onSubmit={vi.fn()}
        initialValues={initialValues}
        render={({ handleSubmit }) => (
          <form onSubmit={handleSubmit}>
            <OptionsForm
              options={options}
              customer={{ uuid: 'test-customer-uuid' } as any}
              {...formProps}
            />
            <button type="submit">Submit</button>
          </form>
        )}
      />,
    );
  };

  describe('groups', () => {
    // Stored in an order unlike the provider's, as a database may return it.
    const groupedOptions = {
      order: ['zeta', 'alpha', 'mid'],
      options: {
        alpha: { type: 'string', label: 'Alpha', group: 'compute' },
        mid: { type: 'string', label: 'Mid' },
        zeta: { type: 'string', label: 'Zeta', group: 'compute' },
      },
    };

    const labels = () =>
      screen
        .getAllByText(/^(Alpha|Mid|Zeta)$/)
        .map((element) => element.textContent);

    it("shows a group's inputs in the provider's order", () => {
      renderForm(groupedOptions, {}, { group: 'compute' });

      expect(labels()).toEqual(['Zeta', 'Alpha']);
    });

    it('shows every input in order without a group', () => {
      renderForm(groupedOptions);

      expect(labels()).toEqual(['Zeta', 'Alpha', 'Mid']);
    });
  });

  describe('visible_if rules', () => {
    const backupOptions = {
      order: ['velero_backups', 'velero_account'],
      options: {
        velero_backups: { type: 'boolean', label: 'Velero backups' },
        velero_account: {
          type: 'string',
          label: 'Velero account',
          required: true,
          visible_if: { field: 'velero_backups', values: [true] },
        },
      },
    };

    const renderWithSubmit = (initialValues = {}) => {
      const onSubmit = vi.fn();
      renderWithProviders(
        <Form
          onSubmit={onSubmit}
          initialValues={initialValues}
          render={({ handleSubmit }) => (
            <form onSubmit={handleSubmit}>
              <OptionsForm options={backupOptions as any} />
              <button type="submit">Submit</button>
            </form>
          )}
        />,
      );
      return onSubmit;
    };

    it('hides a dependent option and does not require it', async () => {
      const onSubmit = renderWithSubmit();
      expect(screen.queryByText('Velero account')).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it('shows and requires the option once the box is ticked', async () => {
      const onSubmit = renderWithSubmit();
      await userEvent.click(screen.getByRole('checkbox'));
      expect(screen.getByText('Velero account')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('clears the value when the option is hidden again', async () => {
      const onSubmit = renderWithSubmit({
        attributes: { velero_backups: true, velero_account: 'mine' },
      });
      expect(screen.getByRole('textbox')).toHaveValue('mine');
      await userEvent.click(screen.getByRole('checkbox'));
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit.mock.calls[0][0].attributes).not.toHaveProperty(
        'velero_account',
      );
      await userEvent.click(screen.getByRole('checkbox'));
      expect(screen.getByRole('textbox')).toHaveValue('');
    });
  });

  describe('transform', () => {
    const bucketOptions = {
      order: ['bucket'],
      options: {
        bucket: {
          type: 'string',
          label: 'Bucket',
          pattern: '[A-Za-z]+',
          transform: { prefix: 'acme-', suffix: '-prod', case: 'lower' },
        },
      },
    };

    const renderWithSubmit = (initialValues = {}) => {
      const onSubmit = vi.fn();
      renderWithProviders(
        <Form
          onSubmit={onSubmit}
          initialValues={initialValues}
          render={({ handleSubmit }) => (
            <form onSubmit={handleSubmit}>
              <OptionsForm options={bucketOptions as any} />
              <button type="submit">Submit</button>
            </form>
          )}
        />,
      );
      return onSubmit;
    };

    it('previews the value that will be saved', async () => {
      renderWithSubmit();
      expect(
        screen.queryByTestId('option-transform-preview'),
      ).not.toBeInTheDocument();
      await userEvent.type(screen.getByRole('textbox'), 'Backups');
      expect(screen.getByTestId('option-transform-preview')).toHaveTextContent(
        'Will be saved as acme-backups-prod',
      );
    });

    it('submits what the user typed; mastermind applies the transform', async () => {
      const onSubmit = renderWithSubmit();
      await userEvent.type(screen.getByRole('textbox'), 'Backups');
      await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit.mock.calls[0][0].attributes).toEqual({
        bucket: 'Backups',
      });
    });

    it('accepts a stored value, checking the pattern without the affixes', async () => {
      const onSubmit = renderWithSubmit({
        attributes: { bucket: 'acme-archive-prod' },
      });
      expect(screen.getByTestId('option-transform-preview')).toHaveTextContent(
        'Will be saved as acme-archive-prod',
      );
      await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it('blocks a value made only of the prefix', async () => {
      const onSubmit = renderWithSubmit();
      await userEvent.type(screen.getByRole('textbox'), 'acme-');
      await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).not.toHaveBeenCalled();
      expect(
        await screen.findByText('Enter a value besides the prefix and suffix.'),
      ).toBeInTheDocument();
      // An invalid value would not be saved, so it is not previewed.
      expect(
        screen.queryByTestId('option-transform-preview'),
      ).not.toBeInTheDocument();
    });
  });

  describe('pattern', () => {
    const slugOptions = {
      order: ['slug'],
      options: {
        slug: {
          type: 'string',
          label: 'Project slug',
          pattern: '[a-z][a-z0-9-]{2,30}',
          pattern_error: 'Lowercase letters, digits and dashes.',
        },
      },
    };

    const renderWithSubmit = () => {
      const onSubmit = vi.fn();
      renderWithProviders(
        <Form
          onSubmit={onSubmit}
          render={({ handleSubmit }) => (
            <form onSubmit={handleSubmit}>
              <OptionsForm options={slugOptions as any} />
              <button type="submit">Submit</button>
            </form>
          )}
        />,
      );
      return onSubmit;
    };

    it('blocks a value that does not match and shows the provider message', async () => {
      const onSubmit = renderWithSubmit();
      await userEvent.type(screen.getByRole('textbox'), 'My Project');
      await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).not.toHaveBeenCalled();
      expect(
        await screen.findByText('Lowercase letters, digits and dashes.'),
      ).toBeInTheDocument();
    });

    it('submits a matching value', async () => {
      const onSubmit = renderWithSubmit();
      await userEvent.type(screen.getByRole('textbox'), 'my-project');
      await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit.mock.calls[0][0].attributes).toEqual({
        slug: 'my-project',
      });
    });

    it('does not require an optional value', async () => {
      const onSubmit = renderWithSubmit();
      await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
  });

  describe('Core rendering behaviors', () => {
    it('renders nothing if options or order is empty', () => {
      renderForm({ options: {}, order: [] });
      // OptionsForm should render nothing. The only interactive element is the test wrapper's Submit button.
      expect(screen.queryAllByRole('textbox')).toHaveLength(0);
      expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
      expect(screen.queryAllByRole('spinbutton')).toHaveLength(0);
    });

    it('skips rendering if option key is missing in options object', () => {
      const options = {
        order: ['exists', 'missing'],
        options: {
          exists: { type: 'string', label: 'I Exist' },
        },
      };

      renderForm(options);
      expect(screen.getByText('I Exist')).toBeInTheDocument();
      expect(screen.queryByText('missing')).not.toBeInTheDocument();
    });

    it('handles help text properly', () => {
      const options = {
        order: ['helper'],
        options: {
          helper: {
            type: 'string',
            label: 'Helper Field',
            help_text: 'This is a tooltip text',
          },
        },
      };

      renderForm(options);
      expect(screen.getByTestId('QuestionIcon')).toBeInTheDocument();
    });
  });

  describe('Field type integrations', () => {
    it('renders default string field as textbox', () => {
      renderForm({
        order: ['field1'],
        options: { field1: { type: 'string', label: 'String Field' } },
      });
      expect(screen.getByText('String Field')).toBeInTheDocument();
      expect(screen.getByRole('textbox')).toBeInTheDocument();
    });

    it('renders text (textarea) field', () => {
      renderForm({
        order: ['field1'],
        options: { field1: { type: 'text', label: 'Text Field' } },
      });
      expect(screen.getByText('Text Field')).toBeInTheDocument();
      // textareas are treated as generic textboxes by ARIA
      const input = screen.getByRole('textbox');
      expect(input.tagName.toLowerCase()).toBe('textarea');
    });

    it('renders boolean field as checkbox', () => {
      renderForm({
        order: ['field1'],
        options: { field1: { type: 'boolean', label: 'Boolean Field' } },
      });
      expect(screen.getByText('Boolean Field')).toBeInTheDocument();
      expect(screen.getByRole('checkbox')).toBeInTheDocument();
    });

    it('renders integer field as spinbutton', () => {
      renderForm({
        order: ['field1'],
        options: { field1: { type: 'integer', label: 'Integer Field' } },
      });
      expect(screen.getByText('Integer Field')).toBeInTheDocument();
      expect(screen.getByRole('spinbutton')).toBeInTheDocument();
    });

    it('renders select_string field as combobox', () => {
      renderForm({
        order: ['field1'],
        options: {
          field1: {
            type: 'select_string',
            label: 'Select String',
            choices: ['A', 'B'],
          },
        },
      });
      expect(screen.getByText('Select String')).toBeInTheDocument();
      expect(screen.getByRole('combobox')).toBeInTheDocument();
    });

    it('renders select_string_multi field as checkbox group', () => {
      renderForm({
        order: ['field1'],
        options: {
          field1: {
            type: 'select_string_multi',
            label: 'Select Multiple String',
            choices: ['Option A', 'Option B'],
          },
        },
      });
      expect(screen.getByText('Select Multiple String')).toBeInTheDocument();
      // Should render a checkbox for each choice
      const checkboxes = screen.getAllByRole('checkbox');
      expect(checkboxes).toHaveLength(2);
      expect(screen.getByText('Option A')).toBeInTheDocument();
      expect(screen.getByText('Option B')).toBeInTheDocument();
    });

    it('renders async select for tenants', () => {
      renderForm({
        order: ['tenant'],
        options: {
          tenant: { type: 'select_openstack_tenant', label: 'Tenant Field' },
        },
      });
      expect(screen.getByText('Tenant Field')).toBeInTheDocument();
      expect(screen.getByText('Select tenant...')).toBeInTheDocument();
    });

    it('renders async select for multiple tenants', () => {
      renderForm({
        order: ['tenants'],
        options: {
          tenants: {
            type: 'select_multiple_openstack_tenants',
            label: 'Tenants Field',
          },
        },
      });
      expect(screen.getByText('Tenants Field')).toBeInTheDocument();
      expect(screen.getByText('Select tenants...')).toBeInTheDocument();
    });

    it('renders async select for instances', () => {
      renderForm({
        order: ['instance'],
        options: {
          instance: {
            type: 'select_openstack_instance',
            label: 'Instance Field',
          },
        },
      });
      expect(screen.getByText('Instance Field')).toBeInTheDocument();
      expect(screen.getByText('Select instance...')).toBeInTheDocument();
    });

    it('renders select_multiple_openstack_instances async select', () => {
      renderForm({
        order: ['instances'],
        options: {
          instances: {
            type: 'select_multiple_openstack_instances',
            label: 'Instances Field',
          },
        },
      });
      expect(screen.getByText('Instances Field')).toBeInTheDocument();
      expect(screen.getByText('Select instance...')).toBeInTheDocument();
    });

    it('renders date field', () => {
      renderForm({
        order: ['date_field'],
        options: { date_field: { type: 'date', label: 'Date Field' } },
      });
      expect(screen.getByText('Date Field')).toBeInTheDocument();
    });

    it('renders time field', () => {
      renderForm({
        order: ['time_field'],
        options: { time_field: { type: 'time', label: 'Time Field' } },
      });
      expect(screen.getByText('Time Field')).toBeInTheDocument();
    });

    it('mounts complex component types without crashing and passes correct field mappings', () => {
      const options = {
        order: ['cond_cascade', 'comp_mult', 'folder_mgr', 'k8s_cluster'],
        options: {
          cond_cascade: { type: 'conditional_cascade', label: 'Cascade' },
          comp_mult: { type: 'component_multiplier', label: 'Multiplier' },
          folder_mgr: { type: 'storage_folder_manager', label: 'Folder Mgr' },
          k8s_cluster: {
            type: 'k8s_cluster_config',
            label: 'K8s Cluster',
          },
        },
      };

      // Ensure they render based on the OptionForm switch map
      renderForm(options);

      expect(
        screen.getByTestId('mock-conditional-cascade'),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId('mock-component-multiplier'),
      ).toBeInTheDocument();
      // The cluster type renders the cluster form.
      expect(
        screen.getByTestId('mock-k8s-k8s_cluster_config'),
      ).toBeInTheDocument();
      // Storage folder manager isn't explicitly mocked above, but it renders a FormGroup/Select natively.
      expect(screen.getByText('Folder Mgr')).toBeInTheDocument();
    });
  });

  describe('Kubernetes configuration options', () => {
    const incompleteConfig = {
      kubernetes_version: '1.30.0',
      topology: '1-datacenter' as const,
      datacenters: [
        {
          id: 'datacenter-1',
          name: 'Datacenter 1',
          node_groups: [
            {
              id: 'dc1-worker-1',
              type: 'worker' as const,
              node_count: 3,
              disk_config: {
                system_disk_size_gb: 20,
                data_disk_size_gb: 100,
              },
            },
          ],
        },
      ],
    };

    it.each(['k8s_cluster_config'])(
      'does not validate completeness of an optional %s',
      (type) => {
        const { params } = getComponentAndParams(
          { type, label: 'Cluster', required: false },
          'cluster',
          undefined,
        );
        // An optional cluster config must not block the form for being
        // incomplete. OptionsForm is also used by the resource option dialogs,
        // where a rejected submit has nowhere to surface and would take every
        // other option down with it.
        expect(params.validate(incompleteConfig)).toBeUndefined();
      },
    );

    it.each(['k8s_cluster_config'])(
      'refuses invalid egress rules of an optional %s',
      (type) => {
        const { params } = getComponentAndParams(
          {
            type,
            label: 'Cluster',
            required: false,
            default_configs: { egress_rules_enabled: false },
          },
          'cluster',
          undefined,
        );
        // The server refuses them, so the card says why before submitting.
        expect(
          params.validate({
            ...incompleteConfig,
            egress_rules: [
              {
                name: 'Out',
                destination_type: 'cidr',
                destination: '10.0.0.0/8',
              },
            ],
          }),
        ).toEqual([expect.stringMatching(/does not accept egress rules/)]);
      },
    );

    it.each(['k8s_cluster_config'])(
      'validates completeness of a required %s',
      (type) => {
        const { params } = getComponentAndParams(
          { type, label: 'Cluster', required: true },
          'cluster',
          undefined,
        );
        expect(params.validate(incompleteConfig)).toEqual([
          expect.stringContaining('OpenStack infrastructure must be selected'),
          expect.stringContaining('OpenStack flavor must be selected'),
        ]);
      },
    );

    it('does not draw a FormGroup label row for a Kubernetes option', () => {
      // The K8s forms render their own titled card. Leaving the FormGroup
      // chrome in place produces a stray asterisk and help icon with no field
      // name next to them.
      renderForm({
        order: ['cluster'],
        options: {
          cluster: {
            type: 'k8s_cluster_config',
            label: 'Cluster config',
            help_text: 'Size your cluster',
            required: true,
          },
        },
      });

      expect(
        screen.getByTestId('mock-k8s-k8s_cluster_config'),
      ).toBeInTheDocument();
      // No label row at all: no help tooltip and no label to hang the
      // required marker on. K8sOptionCard names the block instead.
      expect(screen.queryByTestId('QuestionIcon')).not.toBeInTheDocument();
      expect(screen.queryByText('Cluster config')).not.toBeInTheDocument();
    });
  });

  describe('Validation integration', () => {
    describe('component formula', () => {
      const formulaOptions = (required = false) => ({
        order: ['storage'],
        options: {
          storage: {
            type: 'component_formula',
            label: 'Storage',
            required,
            component_formula_config: {
              targets: [{ component_type: 'data', formula: 'input * 2' }],
            },
          },
        },
      });

      const typeAndLeave = async (value?: string) => {
        const input = screen.getByRole('spinbutton');
        await userEvent.click(input);
        if (value) await userEvent.type(input, value);
        await userEvent.tab();
      };

      it('keeps Required with its own checks', async () => {
        renderForm(formulaOptions(true));
        await typeAndLeave();
        expect(
          await screen.findByText(/This field is required/i),
        ).toBeInTheDocument();
      });

      it('refuses a decimal instead of truncating it', async () => {
        renderForm(formulaOptions());
        await typeAndLeave('2.5');
        expect(
          await screen.findByText('Enter a whole number.'),
        ).toBeInTheDocument();
      });

      it('refuses a value whose calculated limit exceeds the component', async () => {
        renderForm(formulaOptions(), {
          offering: {
            options: formulaOptions(),
            components: [{ type: 'data', name: 'Data', max_value: 100 }],
          },
        });
        await typeAndLeave('60');
        expect(
          await screen.findByText(
            'Calculated Data (120) is above its maximum of 100.',
          ),
        ).toBeInTheDocument();
      });
    });

    describe('component multiplier', () => {
      // The field keeps every keystroke and corrects an out-of-range value
      // when it is left, so the range is only held against a submission here.
      // The field stores its value as text, hence the strings.
      const multiplierValidator = (config?: Record<string, unknown>) =>
        getComponentAndParams(
          {
            type: 'component_multiplier',
            label: 'Nodes',
            component_multiplier_config: config && {
              component_type: 'cores',
              factor: 2,
              ...config,
            },
          },
          'nodes',
          undefined,
        ).params.validate;

      it('accepts a value inside the override range', () => {
        const validate = multiplierValidator({ min_limit: 10, max_limit: 50 });
        expect(validate('25')).toBeUndefined();
        expect(validate('10')).toBeUndefined();
        expect(validate('50')).toBeUndefined();
      });

      it('leaves an empty value to Required', () => {
        const validate = multiplierValidator({ min_limit: 10 });
        expect(validate('')).toBeUndefined();
        expect(validate(undefined)).toBeUndefined();
      });

      it('rejects a value outside the override range', () => {
        const validate = multiplierValidator({ min_limit: 10, max_limit: 50 });
        expect(validate('9')).toBe(
          'Ensure this value is greater than or equal to 10.',
        );
        expect(validate('51')).toBe(
          'Ensure this value is less than or equal to 50.',
        );
      });

      it('rejects a decimal, which the server would truncate', () => {
        const validate = multiplierValidator({ max_limit: 50 });
        expect(validate('2.5')).toBe('Enter a whole number.');
      });

      it('checks nothing without an override range', () => {
        expect(multiplierValidator({})('1000')).toBeUndefined();
        expect(multiplierValidator()('1000')).toBeUndefined();
      });
    });

    it('applies required validation and shows error message on blur', async () => {
      renderForm({
        order: ['mandatory'],
        options: {
          mandatory: {
            type: 'string',
            label: 'Mandatory String',
            required: true,
          },
        },
      });

      const label = screen.getByText('Mandatory String');
      expect(label).toHaveClass("after:content-['*']");

      const input = screen.getByRole('textbox');
      // Touch and leave the field to trigger react-final-form validation
      await userEvent.click(input);
      await userEvent.tab();

      expect(
        await screen.findByText(/This field is required/i),
      ).toBeInTheDocument();
    });

    it('evaluates cross-field validation dynamically', async () => {
      renderForm(
        {
          order: ['min_val', 'max_val'],
          options: {
            min_val: { type: 'integer', label: 'Min' },
            max_val: {
              type: 'integer',
              label: 'Max',
              validators: [{ type: 'gt', target_field: 'min_val' }],
            },
          },
        },
        {
          attributes: { min_val: 10 },
        },
      );

      const inputs = screen.getAllByRole('spinbutton');
      const maxInput = inputs[1];

      // Enter a value smaller than min_val (10)
      await userEvent.click(maxInput);
      await userEvent.clear(maxInput);
      await userEvent.type(maxInput, '5');

      // Submit the form to aggressively trigger validation display
      await userEvent.click(screen.getByText('Submit'));

      expect(
        await screen.findByText(/Must be greater than Min/i),
      ).toBeInTheDocument();

      // Fix the value to be valid
      await userEvent.clear(maxInput);
      await userEvent.type(maxInput, '15');
      await userEvent.click(screen.getByText('Submit'));

      expect(
        screen.queryByText(/Must be greater than Min/i),
      ).not.toBeInTheDocument();
    });

    it('evaluates gte, lt, lte cross-field validations', async () => {
      renderForm(
        {
          order: ['base_val', 'gte_val', 'lt_val', 'lte_val'],
          options: {
            base_val: { type: 'integer', label: 'Base' },
            gte_val: {
              type: 'integer',
              label: 'GTE',
              validators: [{ type: 'gte', target_field: 'base_val' }],
            },
            lt_val: {
              type: 'integer',
              label: 'LT',
              validators: [{ type: 'lt', target_field: 'base_val' }],
            },
            lte_val: {
              type: 'integer',
              label: 'LTE',
              validators: [{ type: 'lte', target_field: 'base_val' }],
            },
          },
        },
        {
          attributes: { base_val: 10 },
        },
      );

      const inputs = screen.getAllByRole('spinbutton');
      const gteInput = inputs[1];
      const ltInput = inputs[2];
      const lteInput = inputs[3];

      // Violate all rules
      await userEvent.type(gteInput, '5'); // 5 >= 10 is false
      await userEvent.type(ltInput, '15'); // 15 < 10 is false
      await userEvent.type(lteInput, '15'); // 15 <= 10 is false

      await userEvent.click(screen.getByText('Submit'));

      expect(
        await screen.findByText(/Must be greater than or equal to Base/i),
      ).toBeInTheDocument();
      expect(
        await screen.findByText(/Must be less than Base/i),
      ).toBeInTheDocument();
      expect(
        await screen.findByText(/Must be less than or equal to Base/i),
      ).toBeInTheDocument();
    });
  });

  describe('OpenStack loaders and Async Selects', () => {
    it('initializes async loaders for OpenStack fields', () => {
      renderForm({
        order: ['tenant', 'instance'],
        options: {
          tenant: { type: 'select_openstack_tenant', label: 'Tenant Field' },
          instance: {
            type: 'select_openstack_instance',
            label: 'Instance Field',
          },
        },
      });

      // Validates the loaders are pre-populated on mount
      expect(fetchOpenstackOptions).toHaveBeenCalledWith(
        'OpenStack.Tenant',
        'test-customer-uuid',
      );
      expect(fetchOpenstackOptions).toHaveBeenCalledWith(
        'OpenStack.Instance',
        'test-customer-uuid',
      );
    });

    it('fetches and displays options when tenant async select is opened', async () => {
      // Mock the returned loader function to provide fake options
      const mockLoadOptions = vi.fn().mockResolvedValue({
        options: [
          {
            project_name: 'Project Alpha',
            name: 'Tenant A',
            backend_id: 't-1',
          },
          {
            project_name: 'Project Alpha',
            name: 'Tenant B',
            backend_id: 't-2',
          },
        ],
      });
      vi.mocked(fetchOpenstackOptions).mockReturnValue(mockLoadOptions);

      renderForm({
        order: ['tenant'],
        options: {
          tenant: { type: 'select_openstack_tenant', label: 'Tenant Field' },
        },
      });

      // Find the select input by its combobox role and click to open the menu
      const combobox = screen.getByRole('combobox');
      await userEvent.click(combobox);

      // Verify the mock loader was triggered
      expect(mockLoadOptions).toHaveBeenCalled();

      // Verify the getOptionLabel formatter returns "Project / Name" correctly
      expect(
        await screen.findByText('Project Alpha / Tenant A'),
      ).toBeInTheDocument();
      expect(screen.getByText('Project Alpha / Tenant B')).toBeInTheDocument();

      // Select an option
      await userEvent.click(screen.getByText('Project Alpha / Tenant A'));

      // The selected value should now be displayed
      expect(screen.getByText('Project Alpha / Tenant A')).toBeInTheDocument();
    });

    it('fetches and displays options for multiple instances async select', async () => {
      const mockLoadOptions = vi.fn().mockResolvedValue({
        options: [
          {
            project_name: 'Project Beta',
            name: 'Instance X',
            backend_id: 'i-1',
          },
        ],
      });
      vi.mocked(fetchOpenstackOptions).mockReturnValue(mockLoadOptions);

      renderForm({
        order: ['instances'],
        options: {
          instances: {
            type: 'select_multiple_openstack_instances',
            label: 'Instances Field',
          },
        },
      });

      const combobox = screen.getByRole('combobox');
      await userEvent.click(combobox);

      expect(
        await screen.findByText('Project Beta / Instance X'),
      ).toBeInTheDocument();
    });
  });

  describe('model selection on an order', () => {
    const modelOptions = {
      order: ['models'],
      options: {
        models: {
          type: 'select_string_multi',
          label: 'Models',
          choices: ['gpt-4o', 'llama'],
        },
      },
    };

    const renderOrder = () => {
      const onSubmit = vi.fn();
      renderWithProviders(
        <Form
          onSubmit={onSubmit}
          render={({ handleSubmit }) => (
            <form onSubmit={handleSubmit}>
              <OptionsForm
                options={modelOptions as any}
                allModelsOption="models"
                orderForm
              />
              <button type="submit">Submit</button>
            </form>
          )}
        />,
      );
      return onSubmit;
    };

    it('starts on All models and orders every model', async () => {
      const user = userEvent.setup();
      const onSubmit = renderOrder();
      expect(screen.getByLabelText('All models')).toBeChecked();
      await user.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit.mock.calls[0][0].attributes.models).toEqual(['*']);
    });

    it('refuses an order with no model ticked', async () => {
      const user = userEvent.setup();
      const onSubmit = renderOrder();
      await user.click(screen.getByLabelText('All models'));
      await user.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).not.toHaveBeenCalled();
      expect(
        screen.getByText('Choose at least one model, or All models.'),
      ).toBeInTheDocument();
    });

    it('orders the models ticked', async () => {
      const user = userEvent.setup();
      const onSubmit = renderOrder();
      await user.click(screen.getByLabelText('All models'));
      await user.click(screen.getByLabelText('llama'));
      await user.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit.mock.calls[0][0].attributes.models).toEqual(['llama']);
    });
  });
});

describe('Network options', () => {
  const NETWORK = {
    type: 'cidr',
    label: 'Cluster network',
    default_configs: {
      ip_version: 'ipv4',
      prefix_length_min: 16,
      prefix_length_max: 28,
      allowed_ranges: ['10.0.0.0/8'],
    },
  };
  const VPN = {
    type: 'ipsec_vpn_config',
    label: 'Site-to-site VPN',
    default_configs: {
      provider_gateway_ip: '203.0.113.10',
      provider_local_subnets: ['10.0.0.0/16'],
      no_overlap_with: ['net'],
    },
  };

  const renderOptions = (options, initialValues = {}) => {
    const onSubmit = vi.fn();
    renderWithProviders(
      <Form
        onSubmit={onSubmit}
        initialValues={initialValues}
        render={({ handleSubmit }) => (
          <form onSubmit={handleSubmit}>
            <OptionsForm options={options} />
            <button type="submit">Submit</button>
          </form>
        )}
      />,
    );
    return onSubmit;
  };

  it('validates a cidr value against the policy', () => {
    const { params } = getComponentAndParams(NETWORK, 'net', undefined);
    expect(params.validate('10.20.0.5/16')).toBe(
      '10.20.0.5/16 has host bits set. Did you mean 10.20.0.0/16?',
    );
    expect(params.validate('10.20.0.0/16')).toBeUndefined();
  });

  it('says what the policy accepts and refuses a wrong network', async () => {
    const onSubmit = renderOptions({
      order: ['net'],
      options: { net: NETWORK },
    });
    expect(
      screen.getByText('IPv4, prefix /16 to /28, inside 10.0.0.0/8'),
    ).toBeInTheDocument();
    const input = screen.getByPlaceholderText('10.0.0.0/16');
    await userEvent.type(input, '10.0.0.0/8');
    await userEvent.tab();
    expect(
      screen.getByText(
        'The network is too large: the prefix length must be at least /16.',
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.clear(input);
    await userEvent.type(input, '10.20.0.0/16');
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      attributes: { net: '10.20.0.0/16' },
    });
  });

  it('edits a list of networks when the policy has multiple', async () => {
    const onSubmit = renderOptions({
      order: ['nets'],
      options: {
        nets: {
          type: 'cidr',
          label: 'Networks',
          default_configs: { multiple: true },
        },
      },
    });
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Network 1' }),
      '10.0.0.0/16',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Add network' }));
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Network 2' }),
      '10.0.1.0/24',
    );
    expect(
      screen.getByText('10.0.1.0/24 overlaps 10.0.0.0/16.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('leaves an optional VPN unset until it is switched on', async () => {
    const onSubmit = renderOptions({
      order: ['vpn'],
      options: { vpn: VPN },
    });
    expect(screen.queryByText('Provider end')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit.mock.calls[0][0]).toEqual({});
  });

  it('submits a VPN with the proposals on the offering defaults', async () => {
    const onSubmit = renderOptions({
      order: ['net', 'vpn'],
      options: { net: NETWORK, vpn: { ...VPN, required: true } },
    });
    // The provider's end, read-only.
    expect(screen.getByText('203.0.113.10')).toBeInTheDocument();
    await userEvent.type(
      within(screen.getByTestId('cidr-option-field')).getByRole('textbox'),
      '10.20.0.0/16',
    );
    await userEvent.type(
      screen.getByPlaceholderText('198.51.100.10'),
      '198.51.100.10',
    );
    const subnet = screen.getByRole('textbox', { name: 'Remote subnet 1' });
    await userEvent.type(subnet, '10.20.1.0/24');
    expect(
      screen.getByText(
        '10.20.1.0/24 overlaps 10.20.0.0/16 of Cluster network.',
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.clear(subnet);
    await userEvent.type(subnet, '192.168.10.0/24');
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit.mock.calls[0][0].attributes.vpn).toEqual({
      peer_gateway_ip: '198.51.100.10',
      peer_id: '',
      remote_subnets: ['192.168.10.0/24'],
      ike_version: 'ikev2',
      phase1: {
        encryption: 'aes256',
        integrity: 'sha256',
        dh_group: 14,
        lifetime: 28800,
      },
      phase2: {
        encryption: 'aes256',
        integrity: 'sha256',
        pfs_group: 14,
        lifetime: 3600,
      },
      dpd: null,
    });
  });

  it('checks a stored VPN against the resource’s other networks', () => {
    const { params } = getComponentAndParams(VPN, 'vpn', undefined);
    expect(
      params.validate(
        {
          peer_gateway_ip: '198.51.100.10',
          remote_subnets: ['10.20.1.0/24'],
        },
        { attributes: {}, networkContext: { net: '10.20.0.0/16' } },
      ),
    ).toEqual({
      remote_subnets: ['10.20.1.0/24 overlaps 10.20.0.0/16 of net.'],
    });
  });
});

describe('Secret options', () => {
  const SECRET = {
    type: 'secret',
    label: 'VPN pre-shared key',
    required: true,
    default_configs: { min_length: 8, max_length: 255 },
  };

  const renderSecret = (option, formProps: Record<string, any> = {}) => {
    const onSubmit = vi.fn();
    renderWithProviders(
      <Form
        onSubmit={onSubmit}
        render={({ handleSubmit }) => (
          <form onSubmit={handleSubmit}>
            <OptionsForm
              options={{ order: ['psk'], options: { psk: option } } as any}
              {...formProps}
            />
            <button type="submit">Submit</button>
          </form>
        )}
      />,
    );
    return onSubmit;
  };

  it('asks for a secret only where an order is placed', () => {
    renderSecret(SECRET);
    expect(screen.queryByText('VPN pre-shared key')).not.toBeInTheDocument();
  });

  it('leaves a required secret out where it is not asked for', async () => {
    const onSubmit = renderSecret(SECRET);
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).toHaveBeenCalled();
  });

  it('takes a secret in a password field, checked against the policy', async () => {
    const onSubmit = renderSecret(SECRET, { secretInputs: true });
    // A password field has no role; its label names it.
    const input = screen.getByLabelText('VPN pre-shared key');
    expect(input).toHaveAttribute('type', 'password');
    expect(
      screen.getByText(/8 to 255 characters, on one line\./),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.type(input, 'short');
    await userEvent.tab();
    expect(screen.getByText('Enter 8 to 255 characters.')).toBeInTheDocument();
    await userEvent.type(input, '-but-now-long');
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      attributes: { psk: 'short-but-now-long' },
    });
  });

  it('takes a multi-line secret in a masked text area', () => {
    renderSecret(
      { ...SECRET, default_configs: { multiline: true } },
      { secretInputs: true },
    );
    const textarea = within(
      screen.getByTestId('secret-option-field'),
    ).getByRole('textbox');
    expect(textarea).toHaveClass('[font-family:text-security-disc]');
    expect(textarea).toHaveAttribute('spellcheck', 'false');
  });

  it('asks nothing for a secret the provider sets, required or not', async () => {
    const onSubmit = renderSecret(
      { ...SECRET, default_configs: { secret_source: 'provider' } },
      { secretInputs: true },
    );
    expect(
      screen.getByText('Set by the provider after provisioning.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).toHaveBeenCalled();
  });
});

describe('Required network option', () => {
  it('holds back an order without the network', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(
      <Form
        onSubmit={onSubmit}
        render={({ handleSubmit }) => (
          <form onSubmit={handleSubmit}>
            <OptionsForm
              options={
                {
                  order: ['net'],
                  options: {
                    net: { type: 'cidr', label: 'Network', required: true },
                  },
                } as any
              }
            />
            <button type="submit">Submit</button>
          </form>
        )}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('This field is required.')).toBeInTheDocument();
  });
});

describe('IPsec option hints', () => {
  const renderVpn = (initialValues = {}) =>
    renderWithProviders(
      <Form
        onSubmit={vi.fn()}
        initialValues={initialValues}
        render={({ handleSubmit }) => (
          <form onSubmit={handleSubmit}>
            <OptionsForm
              options={
                {
                  order: ['net', 'vpn'],
                  options: {
                    net: { type: 'cidr', label: 'Cluster network' },
                    vpn: {
                      type: 'ipsec_vpn_config',
                      label: 'VPN',
                      required: true,
                      default_configs: {
                        provider_local_subnets: ['10.0.0.0/16'],
                        no_overlap_with: ['net'],
                      },
                    },
                  },
                } as any
              }
            />
          </form>
        )}
      />,
    );

  it('names what the remote subnets must keep clear of', () => {
    renderVpn();
    expect(
      screen.getByText(
        /must not overlap the provider’s subnets or Cluster network\./,
      ),
    ).toBeInTheDocument();
  });

  it('keeps the one row of a required list and avoids the provider subnet', () => {
    renderVpn();
    const row = screen.getByRole('textbox', { name: 'Remote subnet 1' });
    expect(row).toHaveAttribute('placeholder', '192.168.10.0/24');
    expect(
      screen.queryByRole('button', { name: 'Remove Remote subnet 1' }),
    ).not.toBeInTheDocument();
  });

  it('says the proposals start on the defaults only on the order form', () => {
    renderVpn();
    expect(
      screen.getByText(/Set to the offering’s defaults\./),
    ).toBeInTheDocument();
  });

  it('calls stored proposals the tunnel’s own', () => {
    renderVpn({
      attributes: {
        vpn: {
          peer_gateway_ip: '198.51.100.10',
          remote_subnets: ['192.168.10.0/24'],
        },
      },
    });
    expect(
      screen.getByText(/The proposals of this tunnel\./),
    ).toBeInTheDocument();
  });
});

describe('Secret option hint', () => {
  it('gives way to the error, which says the same', async () => {
    renderWithProviders(
      <Form
        onSubmit={vi.fn()}
        render={({ handleSubmit }) => (
          <form onSubmit={handleSubmit}>
            <OptionsForm
              secretInputs
              options={
                {
                  order: ['psk'],
                  options: {
                    psk: {
                      type: 'secret',
                      label: 'Key',
                      default_configs: { min_length: 8, max_length: 255 },
                    },
                  },
                } as any
              }
            />
          </form>
        )}
      />,
    );
    expect(screen.getByText(/8 to 255 characters/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Key'), 'short');
    await userEvent.tab();
    expect(screen.getByText('Enter 8 to 255 characters.')).toBeInTheDocument();
    expect(
      screen.queryByText(/8 to 255 characters, on one line/),
    ).not.toBeInTheDocument();
  });
});
