import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { FormField, FormLabel } from '../Form';

import { formatDuration, parseDuration } from './duration';
import { DurationInput, DurationUnitOption } from './DurationInput';

const UNITS: DurationUnitOption[] = [
  { unit: 's', label: 'seconds' },
  { unit: 'm', label: 'minutes' },
  { unit: 'h', label: 'hours' },
  { unit: 'd', label: 'days' },
];

describe('parseDuration', () => {
  it('reads the API form', () => {
    expect(parseDuration('30m')).toBe(1800);
    expect(parseDuration('4h')).toBe(14400);
    expect(parseDuration('2d')).toBe(172800);
    expect(parseDuration('90s')).toBe(90);
    expect(parseDuration(' 4 h ')).toBe(14400);
  });

  it('reads plain seconds, as text or a number', () => {
    expect(parseDuration('5400')).toBe(5400);
    expect(parseDuration(45)).toBe(45);
    expect(parseDuration(0)).toBe(0);
    expect(parseDuration('0s')).toBe(0);
  });

  it('is null for none or for what is not a duration', () => {
    expect(parseDuration('')).toBeNull();
    expect(parseDuration(null)).toBeNull();
    expect(parseDuration(undefined)).toBeNull();
    expect(parseDuration('weekly')).toBeNull();
    expect(parseDuration('4w')).toBeNull();
    expect(parseDuration('4H')).toBeNull();
    expect(parseDuration('-4h')).toBeNull();
    expect(parseDuration('1.5h')).toBeNull();
    expect(parseDuration(1.5)).toBeNull();
    expect(parseDuration(-1)).toBeNull();
  });
});

describe('formatDuration', () => {
  it('writes the largest unit that divides the seconds', () => {
    expect(formatDuration(7200)).toBe('2h');
    expect(formatDuration(5400)).toBe('90m');
    expect(formatDuration(86400)).toBe('1d');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(0)).toBe('0s');
  });

  it('is empty for none or for what is not whole seconds', () => {
    expect(formatDuration(null)).toBe('');
    expect(formatDuration(undefined)).toBe('');
    expect(formatDuration(1.5)).toBe('');
    expect(formatDuration(-60)).toBe('');
  });

  it('round-trips with parseDuration', () => {
    for (const text of ['30m', '4h', '2d', '90s']) {
      expect(formatDuration(parseDuration(text))).toBe(text);
    }
  });
});

const Suffix = ({
  initial = '',
  onChange = vi.fn(),
}: {
  initial?: string;
  onChange?: (value: string) => void;
}) => {
  const [value, setValue] = useState(initial);
  return (
    <FormField controlId="rpo">
      <FormLabel>RPO</FormLabel>
      <DurationInput
        units={UNITS}
        unitLabel="Unit of RPO"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    </FormField>
  );
};

const amountField = () => screen.getByRole('spinbutton', { name: 'RPO' });
const unitField = () => screen.getByRole('combobox', { name: 'Unit of RPO' });

describe('DurationInput', () => {
  it('shows a value in the unit it was written in', () => {
    render(<Suffix initial="60m" />);
    expect(amountField()).toHaveValue(60);
    expect(unitField()).toHaveValue('m');
  });

  it('names the amount by the field label, the unit by unitLabel', () => {
    render(<Suffix />);
    expect(amountField()).toHaveAttribute('id', 'rpo');
    expect(unitField()).toHaveAttribute('id', 'rpo-unit');
  });

  it('starts an empty field in hours', () => {
    render(<Suffix />);
    expect(amountField()).toHaveValue(null);
    expect(unitField()).toHaveValue('h');
  });

  it('writes the amount with the unit, and nothing for an empty amount', async () => {
    const onChange = vi.fn();
    render(<Suffix onChange={onChange} />);
    await userEvent.type(amountField(), '12');
    expect(onChange).toHaveBeenLastCalledWith('12h');
    await userEvent.clear(amountField());
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('keeps the amount when the unit changes', async () => {
    const onChange = vi.fn();
    render(<Suffix initial="4h" onChange={onChange} />);
    await userEvent.selectOptions(unitField(), 'd');
    expect(onChange).toHaveBeenLastCalledWith('4d');
  });

  it('converts a decimal amount to whole seconds, never multiplying it', async () => {
    const onChange = vi.fn();
    render(<Suffix onChange={onChange} />);
    await userEvent.type(amountField(), '1.5');
    expect(onChange).toHaveBeenLastCalledWith('90m');
    // What was typed stays on screen until the field is left.
    expect(amountField()).toHaveValue(1.5);
    expect(unitField()).toHaveValue('h');
    await userEvent.tab();
    expect(amountField()).toHaveValue(90);
    expect(unitField()).toHaveValue('m');
  });

  it('keeps a fractional amount when the unit changes, instead of clearing it', async () => {
    const onChange = vi.fn();
    const Offered = () => {
      const [value, setValue] = useState('90s');
      return (
        <DurationInput
          id="rpo"
          units={UNITS.filter((option) => option.unit !== 's')}
          unitLabel="Unit of RPO"
          value={value}
          onChange={(next) => {
            setValue(next);
            onChange(next);
          }}
        />
      );
    };
    render(<Offered />);
    expect(screen.getByRole('spinbutton')).toHaveValue(1.5);
    expect(unitField()).toHaveValue('m');
    await userEvent.selectOptions(unitField(), 'h');
    expect(onChange).toHaveBeenLastCalledWith('90m');
    expect(screen.getByRole('spinbutton')).toHaveValue(1.5);
    expect(unitField()).toHaveValue('h');
  });

  it('keeps a unit picked while the amount is empty', async () => {
    const onChange = vi.fn();
    render(<Suffix onChange={onChange} />);
    await userEvent.selectOptions(unitField(), 'm');
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.type(amountField(), '5');
    expect(onChange).toHaveBeenLastCalledWith('5m');
    expect(unitField()).toHaveValue('m');
  });

  it('works in seconds, keeping the picked unit', async () => {
    const Seconds = () => {
      const [value, setValue] = useState<number | null>(5400);
      return (
        <>
          <DurationInput
            format="seconds"
            id="rto"
            units={UNITS}
            unitLabel="Unit"
            value={value}
            onChange={setValue}
          />
          <output>{String(value)}</output>
        </>
      );
    };
    render(<Seconds />);
    const amount = screen.getByRole('spinbutton');
    expect(amount).toHaveValue(90);
    expect(screen.getByRole('combobox')).toHaveValue('m');

    await userEvent.clear(amount);
    await userEvent.type(amount, '60');
    // 3600 seconds, still shown as 60 minutes: the picked unit divides it.
    expect(screen.getByRole('status')).toHaveTextContent('3600');
    expect(amount).toHaveValue(60);
    expect(screen.getByRole('combobox')).toHaveValue('m');

    await userEvent.clear(amount);
    expect(screen.getByRole('status')).toHaveTextContent('null');
  });

  it('shows seconds in the largest offered unit that divides them', () => {
    render(
      <DurationInput
        format="seconds"
        units={UNITS.filter((option) => option.unit !== 's')}
        unitLabel="Unit"
        value={7200}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole('spinbutton')).toHaveValue(2);
    expect(screen.getByRole('combobox')).toHaveValue('h');
  });

  it('marks the amount invalid and disables both controls', () => {
    render(
      <DurationInput
        units={UNITS}
        unitLabel="Unit"
        value="4h"
        onChange={vi.fn()}
        invalid
        disabled
      />,
    );
    expect(screen.getByRole('spinbutton')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByRole('spinbutton')).toBeDisabled();
    expect(screen.getByRole('combobox')).toBeDisabled();
  });
});
