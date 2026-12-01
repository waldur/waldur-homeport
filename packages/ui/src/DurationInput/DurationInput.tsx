import { useContext, useState } from 'react';

import { cn } from '../cn';
import { FieldContext } from '../Form/controlId';
import { NativeSelect, NumberInput } from '../Input';

import {
  DurationUnit,
  formatDuration,
  parseDuration,
  splitDuration,
  UNIT_SECONDS,
  writtenUnit,
} from './duration';

export interface DurationUnitOption {
  unit: DurationUnit;
  /** Already translated: "minutes", "hours". */
  label: string;
}

interface DurationInputBaseProps {
  /** The units to offer, in the order the list shows them. */
  units: readonly DurationUnitOption[];
  /** The unit list's accessible name, already translated ("Unit of RPO"). */
  unitLabel: string;
  /** The unit an empty field starts in. Defaults to hours when offered,
   * else the first unit. */
  defaultUnit?: DurationUnit;
  /** The amount field's id; a `FormField`'s `controlId` otherwise, so its
   * label names the amount. The unit list takes `<id>-unit`. */
  id?: string;
  invalid?: boolean;
  disabled?: boolean;
  onBlur?(): void;
  className?: string;
}

export type DurationInputProps = DurationInputBaseProps &
  (
    | {
        /** `suffix` (default): the value is the API's text form, "4h"; empty
         * for none. */
        format?: 'suffix';
        value: string | null | undefined;
        onChange(value: string): void;
      }
    | {
        /** `seconds`: the value is a number of seconds; null for none. */
        format: 'seconds';
        value: number | null | undefined;
        onChange(value: number | null): void;
      }
  );

/**
 * A duration entered as a whole number and a unit (seconds, minutes, hours,
 * days). The value is either the API's text form ("4h", `format="suffix"`)
 * or a number of seconds (`format="seconds"`). A value is shown in the unit
 * it was written in, or the unit last picked when that divides it, else the
 * largest offered unit that divides it exactly. While the amount is empty the
 * picked unit is kept, so it is not lost before a number is typed.
 */
export const DurationInput = (props: DurationInputProps) => {
  const {
    units,
    unitLabel,
    defaultUnit,
    id,
    invalid,
    disabled,
    onBlur,
    className,
  } = props;
  const field = useContext(FieldContext);
  const offered = units.map((option) => option.unit);
  const total = parseDuration(props.value);
  const [picked, setPicked] = useState<DurationUnit>(
    () =>
      writtenUnit(props.value) ??
      (total !== null ? splitDuration(total, offered).unit : undefined) ??
      defaultUnit ??
      (offered.includes('h') ? 'h' : offered[0]),
  );

  const [draft, setDraft] = useState<{
    amount: string;
    unit: DurationUnit;
  } | null>(null);

  let unit: DurationUnit = picked;
  let amount = '';
  if (total !== null) {
    const written = writtenUnit(props.value);
    if (written && offered.includes(written)) {
      unit = written;
    } else if (offered.includes(picked) && total % UNIT_SECONDS[picked] === 0) {
      unit = picked;
    } else {
      unit = splitDuration(total, offered).unit;
    }
    amount = String(total / UNIT_SECONDS[unit]);
  }
  // While typing "1.5" hours the value is already "90m"; keep showing what was
  // typed, in its unit, as long as it still means the same duration.
  if (
    draft &&
    total !== null &&
    Math.round(Number(draft.amount) * UNIT_SECONDS[draft.unit]) === total
  ) {
    unit = draft.unit;
    amount = draft.amount;
  }

  /**
   * Sends an amount in a unit as the value. A fraction ("1.5" hours) is
   * converted to whole seconds and written in the largest unit that holds it
   * exactly ("90m"), so it is never dropped or misread.
   */
  const emit = (nextAmount: string, nextUnit: DurationUnit) => {
    if (nextAmount.trim() === '') {
      if (props.format === 'seconds') props.onChange(null);
      else props.onChange('');
      return;
    }
    const number = Number(nextAmount);
    if (!Number.isFinite(number) || number < 0) return;
    const seconds = Math.round(number * UNIT_SECONDS[nextUnit]);
    if (props.format === 'seconds') {
      props.onChange(seconds);
    } else if (seconds % UNIT_SECONDS[nextUnit] === 0) {
      props.onChange(`${seconds / UNIT_SECONDS[nextUnit]}${nextUnit}`);
    } else {
      props.onChange(formatDuration(seconds));
    }
  };

  const baseId = id ?? field?.controlId;

  return (
    <div className={cn('flex gap-2', className)} data-slot="duration-input">
      <div className="w-32 shrink-0">
        <NumberInput
          id={baseId}
          inputMode="numeric"
          min={0}
          step={1}
          value={amount}
          invalid={invalid}
          disabled={disabled}
          onBlur={() => {
            setDraft(null);
            onBlur?.();
          }}
          onValueChange={(next) => {
            const text = String(next ?? '');
            setPicked(unit);
            setDraft({ amount: text, unit });
            emit(text, unit);
          }}
        />
      </div>
      <NativeSelect
        id={baseId ? `${baseId}-unit` : undefined}
        aria-label={unitLabel}
        value={unit}
        fit
        disabled={disabled}
        onBlur={onBlur}
        onChange={(event) => {
          const next = event.target.value as DurationUnit;
          setPicked(next);
          if (amount !== '') {
            setDraft({ amount, unit: next });
            emit(amount, next);
          }
        }}
      >
        {units.map((option) => (
          <option key={option.unit} value={option.unit}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
};
