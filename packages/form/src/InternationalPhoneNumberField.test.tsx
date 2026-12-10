import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Field, Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import {
  InternationalPhoneNumberField,
  internationalPhoneNumber,
  submittablePhoneNumber,
} from './InternationalPhoneNumberField';
import {
  afterCallingCode,
  formatE164PhoneNumber,
  isE164PhoneNumber,
  joinPhoneNumber,
  splitPhoneNumber,
  stripCallingCode,
} from './phoneCallingCodes';

const renderField = (initial?: string, strict = false) => {
  const values: { current: Record<string, any> } = { current: {} };
  render(
    <Form
      onSubmit={() => undefined}
      initialValues={{ phone: initial }}
      render={() => (
        <>
          <Field
            name="phone"
            component={InternationalPhoneNumberField as any}
            validate={
              strict
                ? (...args: [any, any, any]) =>
                    internationalPhoneNumber(...args) ??
                    submittablePhoneNumber(...args)
                : internationalPhoneNumber
            }
          />
          <Field
            name="phone"
            subscription={{ value: true, error: true }}
            render={({ input, meta }) => {
              values.current = { value: input.value, error: meta.error };
              return null;
            }}
          />
        </>
      )}
    />,
  );
  return {
    values,
    select: screen.getByTestId('phone-country-code') as HTMLSelectElement,
    number: screen.getByRole('textbox') as HTMLInputElement,
  };
};

describe('InternationalPhoneNumberField', () => {
  it('stores the chosen country code and the number in E.164 form', async () => {
    const { values, select, number } = renderField();
    await userEvent.selectOptions(select, 'EE');
    await userEvent.type(number, '5555 1234');
    expect(values.current).toEqual({ value: '+37255551234', error: undefined });
  });

  it('drops the trunk prefix of a number dialled within the country', async () => {
    const { values, select, number } = renderField();
    await userEvent.selectOptions(select, 'GB');
    await userEvent.type(number, '07911 123456');
    expect(values.current.value).toBe('+447911123456');
  });

  it('shows a stored number with its country code', () => {
    const { select, number } = renderField('+3725551234');
    expect(select.value).toBe('EE');
    expect(number.value).toBe('5551234');
  });

  it('takes a number typed with its own calling code as it is', async () => {
    const { values, select, number } = renderField();
    await userEvent.type(number, '+49 30 1234567');
    expect(values.current.value).toBe('+49301234567');
    expect(select.value).toBe('DE');
  });

  it('moves a calling code typed into the country select', async () => {
    const { values, select, number } = renderField();
    await userEvent.selectOptions(select, 'EE');
    await userEvent.type(number, '+49 30 1234567');
    expect(select.value).toBe('DE');
    // The number box holds the number within Germany, not the code again.
    expect(number.value).toBe('30 1234567');
    expect(values.current.value).toBe('+49301234567');
  });

  it('lets a country picked afterwards win over the calling code typed', async () => {
    const { values, select, number } = renderField();
    await userEvent.type(number, '+44 7911 123456');
    expect(select.value).toBe('GB');
    await userEvent.selectOptions(select, 'EE');
    expect(select.value).toBe('EE');
    expect(number.value).toBe('7911 123456');
    expect(values.current.value).toBe('+3727911123456');
  });

  it('refuses a number with letters in it instead of dropping them', async () => {
    const { values, select, number } = renderField();
    await userEvent.selectOptions(select, 'EE');
    await userEvent.type(number, 'abc5551234');
    expect(values.current.value).not.toBe('+3725551234');
    expect(values.current.error).toBe(
      'Enter a valid phone number: 8 to 15 digits including the country code.',
    );
  });

  it('asks for a country code for a number typed without one', async () => {
    const { values, number } = renderField();
    await userEvent.type(number, '5551234');
    expect(values.current.error).toBe(
      'Choose a country code and enter the number.',
    );
  });

  it('shows an answer saved as free text without refusing it', () => {
    const { values, select, number } = renderField('call the office');
    expect(select.value).toBe('');
    expect(number.value).toBe('call the office');
    expect(values.current).toEqual({
      value: 'call the office',
      error: undefined,
    });
  });

  it('checks an answer saved as free text once it is changed', async () => {
    const { values, number } = renderField('call the office');
    await userEvent.type(number, '!');
    expect(values.current.error).toBe(
      'Choose a country code and enter the number.',
    );
  });

  it('refuses an unchanged free text answer for submitting', () => {
    const { values } = renderField('040-123 4567', true);
    expect(values.current.error).toBe(
      'Enter this number with its country code to submit.',
    );
  });

  it('does not mark an unchanged free text answer as invalid', async () => {
    const { number } = renderField('040-123 4567', true);
    await userEvent.click(number);
    await userEvent.tab();
    expect(number).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('clears the answer when the number is removed', async () => {
    const { values, number } = renderField('+3725551234');
    await userEvent.clear(number);
    expect(values.current.value).toBeFalsy();
    expect(values.current.error).toBeUndefined();
  });
});

describe('phone calling codes', () => {
  it('matches the longest calling code', () => {
    expect(splitPhoneNumber('+18765551234')).toEqual({
      region: 'JM',
      national: '5551234',
    });
    expect(splitPhoneNumber('+12025551234')).toEqual({
      region: 'US',
      national: '2025551234',
    });
  });

  it('keeps the chosen country among those sharing a code', () => {
    expect(splitPhoneNumber('+16135551234', 'CA')?.region).toBe('CA');
    expect(splitPhoneNumber('+77012345678')?.region).toBe('RU');
  });

  it('refuses what is not in E.164 form', () => {
    expect(splitPhoneNumber('5551234')).toBeNull();
    expect(splitPhoneNumber('+123')).toBeNull();
  });

  it('drops only what a number is written with', () => {
    expect(joinPhoneNumber('EE', '(555) 12-34/5.6')).toBe('+372555123456');
    expect(isE164PhoneNumber(joinPhoneNumber('EE', 'abc5551234'))).toBe(false);
    expect(isE164PhoneNumber(joinPhoneNumber('EE', '555+1234'))).toBe(false);
  });

  it('strips the calling code a number was typed with', () => {
    expect(stripCallingCode('+44 7911 123456')).toBe('7911123456');
    expect(stripCallingCode('00372 5555')).toBe('5555');
    expect(stripCallingCode('5555')).toBeNull();
  });

  it('reads what follows the calling code as it was typed', () => {
    expect(afterCallingCode('+49 30 1234567', 2)).toBe('30 1234567');
    expect(afterCallingCode('00 1 876-555 1234', 4)).toBe('555 1234');
  });

  it('formats a stored number with its calling code apart', () => {
    expect(formatE164PhoneNumber('+3725551234')).toBe('+372 5551234');
    expect(formatE164PhoneNumber('+49301234567')).toBe('+49 301234567');
    expect(formatE164PhoneNumber('+18765551234')).toBe('+1 876 5551234');
    expect(formatE164PhoneNumber('040-123 4567')).toBe('040-123 4567');
  });

  it('keeps the leading zero where the country does', () => {
    expect(joinPhoneNumber('IT', '06 1234 5678')).toBe('+390612345678');
    expect(joinPhoneNumber('FR', '06 12 34 56 78')).toBe('+33612345678');
  });
});
