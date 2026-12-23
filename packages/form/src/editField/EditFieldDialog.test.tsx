import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { NumberField } from '../NumberField';
import { required } from '../required';
import { StringField } from '../StringField';

import { EditFieldDialog } from './EditFieldDialog';
import { FieldEditButtonProps } from './FieldEditButton.types';

vi.mock('waldur-ui', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  ModalDialog: ({ children, footer }: any) => (
    <div>
      {children}
      {footer}
    </div>
  ),
  CloseDialogButton: () => <button type="button">Cancel</button>,
}));

vi.mock('../SubmitButton', () => ({
  SubmitButton: ({ label, disabled }: any) => (
    <button type="submit" disabled={disabled}>
      {label}
    </button>
  ),
}));

const renderDialog = (resolve: Partial<FieldEditButtonProps>) =>
  render(
    <EditFieldDialog
      resolve={
        {
          label: 'Organization name',
          fieldComponent: StringField,
          fieldProps: {},
          ...resolve,
        } as FieldEditButtonProps
      }
    />,
  );

const submit = () =>
  userEvent.click(screen.getByRole('button', { name: /confirm/i }));

describe('EditFieldDialog', () => {
  it('submits an empty string when a text field is cleared', async () => {
    const callback = vi.fn().mockResolvedValue({});
    renderDialog({
      scope: { organization: 'AI Platform Services' },
      name: 'organization',
      callback,
      emptyValue: '',
    });

    await userEvent.clear(screen.getByRole('textbox'));
    await submit();

    // Regression: React Final Form parses "" to undefined, which JSON.stringify
    // drops — the PATCH used to omit the key and silently keep the old value.
    await waitFor(() =>
      expect(callback).toHaveBeenCalledWith({ organization: '' }),
    );
  });

  it('submits null when a numeric field is cleared', async () => {
    const callback = vi.fn().mockResolvedValue({});
    renderDialog({
      scope: { limit: 42 },
      name: 'limit',
      callback,
      fieldComponent: NumberField as any,
      emptyValue: null,
    });

    await userEvent.clear(screen.getByRole('spinbutton'));
    await submit();

    await waitFor(() => expect(callback).toHaveBeenCalledWith({ limit: null }));
  });

  it('blocks clearing a numeric field that has a required validator', async () => {
    // A non-null numeric column: clearing must be stopped in the dialog, not
    // sent as null for the server to reject.
    const callback = vi.fn().mockResolvedValue({});
    renderDialog({
      scope: { lookback_years: 3 },
      name: 'lookback_years',
      callback,
      fieldComponent: NumberField as any,
      fieldProps: { min: 1, validate: required },
      emptyValue: null,
    });

    await userEvent.clear(screen.getByRole('spinbutton'));

    expect(screen.getByRole('button', { name: /confirm/i })).toBeDisabled();
    expect(callback).not.toHaveBeenCalled();
  });

  it('says why a changed value is refused before it is sent', async () => {
    const callback = vi.fn().mockResolvedValue({});
    renderDialog({
      scope: { limit: 3 },
      name: 'limit',
      callback,
      fieldComponent: NumberField as any,
      fieldProps: {
        validate: (value) =>
          Number(value) >= 1 ? undefined : 'Enter at least 1.',
      },
      showFieldError: true,
    });

    expect(screen.queryByText('Enter at least 1.')).toBeNull();
    const input = screen.getByRole('spinbutton');
    await userEvent.clear(input);
    await userEvent.type(input, '0');

    expect(screen.getByText('Enter at least 1.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /confirm/i })).toBeDisabled();
  });

  it('leaves the reason to a control that gives it itself', async () => {
    renderDialog({
      scope: { limit: 3 },
      name: 'limit',
      callback: vi.fn(),
      fieldComponent: NumberField as any,
      fieldProps: {
        validate: (value) =>
          Number(value) >= 1 ? undefined : 'Enter at least 1.',
      },
    });

    const input = screen.getByRole('spinbutton');
    await userEvent.clear(input);
    await userEvent.type(input, '0');

    expect(screen.queryByText('Enter at least 1.')).toBeNull();
  });

  it('still submits the typed value for a non-empty edit', async () => {
    const callback = vi.fn().mockResolvedValue({});
    renderDialog({
      scope: { organization: 'AI Platform Services' },
      name: 'organization',
      callback,
      emptyValue: '',
    });

    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'Acme Ltd');
    await submit();

    await waitFor(() =>
      expect(callback).toHaveBeenCalledWith({ organization: 'Acme Ltd' }),
    );
  });

  it('falls back to an empty string when no emptyValue is supplied', async () => {
    const callback = vi.fn().mockResolvedValue({});
    renderDialog({
      scope: { job_title: 'Platform Administrator' },
      name: 'job_title',
      callback,
    });

    await userEvent.clear(screen.getByRole('textbox'));
    await submit();

    await waitFor(() =>
      expect(callback).toHaveBeenCalledWith({ job_title: '' }),
    );
  });

  it('writes the cleared value at a nested path', async () => {
    const callback = vi.fn().mockResolvedValue({});
    renderDialog({
      scope: { service_attributes: { backend_url: 'https://example.com' } },
      name: 'service_attributes.backend_url',
      callback,
      emptyValue: '',
    });

    await userEvent.clear(screen.getByRole('textbox'));
    await submit();

    await waitFor(() =>
      expect(callback).toHaveBeenCalledWith({
        service_attributes: { backend_url: '' },
      }),
    );
  });

  it('shows what the server refused about the field under it', async () => {
    const callback = vi.fn().mockRejectedValue({
      compliance_checklist: ['This form belongs to another organisation.'],
      status: 400,
      response: { status: 400 },
    });
    renderDialog({
      scope: { compliance_checklist: 'Ethics' },
      name: 'compliance_checklist',
      callback,
      emptyValue: '',
    });

    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'Foreign form');
    await submit();

    expect(
      await screen.findByText('This form belongs to another organisation.'),
    ).toBeInTheDocument();

    // Changing the value hides it and lets the user try again.
    await userEvent.type(input, ' 2');
    expect(
      screen.queryByText('This form belongs to another organisation.'),
    ).toBeNull();
    expect(screen.getByRole('button', { name: /confirm/i })).toBeEnabled();
  });

  it('shows nothing under the field when the refusal is about something else', async () => {
    const callback = vi.fn().mockRejectedValue({
      detail: 'Not allowed.',
      status: 403,
      response: { status: 403 },
    });
    renderDialog({
      scope: { organization: 'AI Platform Services' },
      name: 'organization',
      callback,
      emptyValue: '',
    });

    await userEvent.type(screen.getByRole('textbox'), ' Ltd');
    await submit();

    await waitFor(() => expect(callback).toHaveBeenCalled());
    expect(screen.queryByText('Not allowed.')).toBeNull();
  });

  it('shows the message a callback rejects with for its field', async () => {
    const callback = vi.fn().mockRejectedValue({
      fieldError: ['Needs another permission.'],
    });
    renderDialog({
      scope: { organization: 'AI Platform Services' },
      name: 'organization',
      callback,
      emptyValue: '',
    });

    await userEvent.type(screen.getByRole('textbox'), ' Ltd');
    await submit();

    expect(
      await screen.findByText('Needs another permission.'),
    ).toBeInTheDocument();
  });

  // A hint says what to do about the refusal: it is not one of its errors.
  it('shows the hints a callback rejects with apart from the errors', async () => {
    const callback = vi.fn().mockRejectedValue({
      fieldError: ['Needs another setting.'],
      fieldHint: ['Set it on the other tab first.'],
    });
    renderDialog({
      scope: { organization: 'AI Platform Services' },
      name: 'organization',
      callback,
      emptyValue: '',
    });

    await userEvent.type(screen.getByRole('textbox'), ' Ltd');
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Needs another setting.',
    );
    const hint = screen.getByText('Set it on the other tab first.');
    expect(screen.getByRole('alert')).not.toContainElement(hint);
  });

  it('pre-fills the value at a nested path and submits the edit there', async () => {
    const callback = vi.fn().mockResolvedValue({});
    renderDialog({
      scope: { service_attributes: { backend_url: 'https://old.example' } },
      name: 'service_attributes.backend_url',
      callback,
    });

    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('https://old.example');
    await userEvent.clear(input);
    await userEvent.type(input, 'https://new.example');
    await submit();

    await waitFor(() =>
      expect(callback).toHaveBeenCalledWith({
        service_attributes: { backend_url: 'https://new.example' },
      }),
    );
  });

  it('submits null at a nested path when a numeric field is cleared', async () => {
    const callback = vi.fn().mockResolvedValue({});
    renderDialog({
      scope: { limits: { cpu: 4 } },
      name: 'limits.cpu',
      callback,
      fieldComponent: NumberField as any,
      emptyValue: null,
    });

    await userEvent.clear(screen.getByRole('spinbutton'));
    await submit();

    await waitFor(() =>
      expect(callback).toHaveBeenCalledWith({ limits: { cpu: null } }),
    );
  });
});
