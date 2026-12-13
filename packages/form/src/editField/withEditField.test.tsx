import { render, screen } from '@testing-library/react';
import { FieldRenderProps } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';
import { DASH } from 'waldur-ui';

import { CommaSeparatedListField } from '../CommaSeparatedListField';
import { NumberField } from '../NumberField';

import { EditFieldProvider } from './EditFieldContext';
import { withEditField } from './withEditField';

// Mock PropertyItem from waldur-ui to easily inspect what props it received
vi.mock('waldur-ui', async () => {
  const actual = await vi.importActual<any>('waldur-ui');
  return {
    ...actual,
    PropertyItem: (props: any) => (
      <div data-testid="property-item">
        <span data-testid="fti-value">{props.value}</span>
        <div data-testid="fti-actions">{props.actions}</div>
      </div>
    ),
  };
});

// Mock FieldEditButton to easily inspect what props it received
vi.mock('./FieldEditButton', () => ({
  FieldEditButton: (props: any) => (
    <div
      data-testid="field-edit-button"
      data-tooltip={props.tooltip}
      data-icon={props.iconNode ? 'custom-icon' : 'default'}
      data-empty-value={JSON.stringify(props.emptyValue)}
    />
  ),
}));

describe('withEditField', () => {
  const DummyField = () => <input />;
  const EnhancedField = withEditField(DummyField);

  it('throws an error if rendered outside of EditFieldProvider', () => {
    // React testing library suppresses error boundaries by default, but we expect an error to be thrown.
    // To prevent the test from failing due to the uncaught error, we spy on console.error
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    expect(() => {
      render(<EnhancedField name="test" label="Test" />);
    }).toThrow(/"scope" and "callback" must be provided/);

    consoleError.mockRestore();
  });

  it('renders correctly within provider and propagates tooltip and iconNode', () => {
    const scope = { test: 'initial value' };
    const callback = vi.fn();

    render(
      <EditFieldProvider scope={scope} callback={callback}>
        <EnhancedField
          name="test"
          label="Test"
          tooltip="Custom Tooltip"
          iconNode={<div data-testid="custom-lock" />}
        />
      </EditFieldProvider>,
    );

    expect(screen.getByTestId('property-item')).toBeInTheDocument();

    const editBtn = screen.getByTestId('field-edit-button');
    expect(editBtn).toHaveAttribute('data-tooltip', 'Custom Tooltip');
    expect(editBtn).toHaveAttribute('data-icon', 'custom-icon');
  });

  it('shows the value at a nested name, and keeps falsy values', () => {
    render(
      <EditFieldProvider
        scope={{
          service_attributes: { backend_url: 'https://x', debug: false },
        }}
        callback={vi.fn()}
      >
        <EnhancedField
          name="service_attributes.backend_url"
          label="URL"
          renderValue={(value) => `url: ${value}`}
        />
        <EnhancedField
          name="service_attributes.debug"
          label="Debug"
          renderValue={(value) => `debug: ${value}`}
        />
      </EditFieldProvider>,
    );

    const values = screen.getAllByTestId('fti-value');
    expect(values[0]).toHaveTextContent('url: https://x');
    expect(values[1]).toHaveTextContent('debug: false');
  });

  it('respects renderValue override', () => {
    const scope = { test: 'initial value' };
    const callback = vi.fn();

    render(
      <EditFieldProvider scope={scope} callback={callback}>
        <EnhancedField
          name="test"
          label="Test"
          renderValue={(val) => <b data-testid="bold-val">{val}</b>}
        />
      </EditFieldProvider>,
    );

    expect(screen.getByTestId('bold-val')).toHaveTextContent('initial value');
  });

  it('falls back to a dash when renderValue returns null', () => {
    const scope = { test: null };
    const callback = vi.fn();

    render(
      <EditFieldProvider scope={scope} callback={callback}>
        <EnhancedField name="test" label="Test" renderValue={() => null} />
      </EditFieldProvider>,
    );

    expect(screen.getByTestId('fti-value')).toHaveTextContent(DASH);
  });

  it('renders option labels (not raw values) for multi-select arrays', () => {
    const SelectLike = (
      props: FieldRenderProps<any> & {
        options: { value: string; label: string }[];
      },
    ) => <input {...props.input} />;
    const EnhancedSelect = withEditField(SelectLike);
    const scope = { roles: ['a', 'c'] };
    const callback = vi.fn();

    render(
      <EditFieldProvider scope={scope} callback={callback}>
        <EnhancedSelect
          name="roles"
          label="Roles"
          options={[
            { value: 'a', label: 'Alpha' },
            { value: 'b', label: 'Beta' },
            { value: 'c', label: 'Gamma' },
          ]}
        />
      </EditFieldProvider>,
    );

    expect(screen.getByTestId('fti-value')).toHaveTextContent('Alpha, Gamma');
  });

  it('renders a comma-separated string value without crashing', () => {
    const CommaSeparatedEditField = withEditField(CommaSeparatedListField);
    const scope = { notification_emails: 'info@agri.ee,alt@agri.ee' };
    const callback = vi.fn();

    render(
      <EditFieldProvider scope={scope} callback={callback}>
        <CommaSeparatedEditField
          name="notification_emails"
          label="Notification emails"
        />
      </EditFieldProvider>,
    );

    expect(screen.getByTestId('fti-value')).toHaveTextContent(
      'info@agri.ee, alt@agri.ee',
    );
  });

  it('joins an array value for comma-separated fields', () => {
    const CommaSeparatedEditField = withEditField(CommaSeparatedListField);
    const scope = { notification_emails: ['info@agri.ee', 'alt@agri.ee'] };
    const callback = vi.fn();

    render(
      <EditFieldProvider scope={scope} callback={callback}>
        <CommaSeparatedEditField
          name="notification_emails"
          label="Notification emails"
        />
      </EditFieldProvider>,
    );

    expect(screen.getByTestId('fti-value')).toHaveTextContent(
      'info@agri.ee, alt@agri.ee',
    );
  });

  describe('isStaffOnly', () => {
    const renderStaffOnly = (isStaff?: boolean) =>
      render(
        <EditFieldProvider
          scope={{ test: 'x' }}
          callback={vi.fn()}
          isStaff={isStaff}
        >
          <EnhancedField name="test" label="Test" isStaffOnly />
        </EditFieldProvider>,
      );

    it('is editable for staff, with the staff marker', () => {
      renderStaffOnly(true);
      expect(screen.getByTestId('field-edit-button')).toBeInTheDocument();
      expect(screen.getByLabelText('Staff action')).toBeInTheDocument();
    });

    it('is read-only for everyone else, with only the marker', () => {
      renderStaffOnly();
      expect(screen.queryByTestId('field-edit-button')).not.toBeInTheDocument();
      expect(screen.getByLabelText('Staff action')).toBeInTheDocument();
    });
  });

  describe('emptyValue', () => {
    const renderField = (node) => {
      render(
        <EditFieldProvider scope={{ test: 'x', limit: 1 }} callback={vi.fn()}>
          {node}
        </EditFieldProvider>,
      );
      return screen
        .getByTestId('field-edit-button')
        .getAttribute('data-empty-value');
    };

    it('defaults to an empty string for text-like fields', () => {
      expect(renderField(<EnhancedField name="test" label="Test" />)).toBe(
        '""',
      );
    });

    it('defaults to null for numeric fields', () => {
      const NumberEditField = withEditField(NumberField);
      expect(renderField(<NumberEditField name="limit" label="Limit" />)).toBe(
        'null',
      );
    });

    it('honours an explicit override', () => {
      expect(
        renderField(<EnhancedField name="test" label="Test" emptyValue={[]} />),
      ).toBe('[]');
    });
  });

  it('renders an empty string for a null comma-separated value', () => {
    const CommaSeparatedEditField = withEditField(CommaSeparatedListField);
    const scope = { notification_emails: null };
    const callback = vi.fn();

    render(
      <EditFieldProvider scope={scope} callback={callback}>
        <CommaSeparatedEditField
          name="notification_emails"
          label="Notification emails"
        />
      </EditFieldProvider>,
    );

    expect(screen.getByTestId('fti-value').textContent).toBe('');
  });
});
