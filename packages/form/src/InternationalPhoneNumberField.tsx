import { PhoneIcon } from '@phosphor-icons/react';
import { FieldState } from 'final-form';
import { FC, useMemo, useState } from 'react';
import { FieldRenderProps } from 'react-final-form';
import { getDateLocale, translate } from 'waldur-i18n-runtime';
import { FieldScope, NativeSelect } from 'waldur-ui';

import { BaseInputField } from './InputField';
import {
  afterCallingCode,
  CALLING_CODES,
  compactPhoneNumber,
  getCallingCode,
  isE164PhoneNumber,
  joinPhoneNumber,
  splitPhoneNumber,
  stripCallingCode,
} from './phoneCallingCodes';

export { formatE164PhoneNumber, isE164PhoneNumber } from './phoneCallingCodes';

/** The country's name in the UI language, or its code when it has none. */
const getRegionNames = (locale: string) => {
  let names: Intl.DisplayNames | undefined;
  try {
    names = new Intl.DisplayNames([locale], { type: 'region' });
  } catch {
    names = undefined;
  }
  return Object.keys(CALLING_CODES)
    .map((region) => {
      let name = region;
      try {
        name = names?.of(region) ?? region;
      } catch {
        // An unknown region keeps its code.
      }
      return {
        value: region,
        label: `${name} +${getCallingCode(region)}`,
        name,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
};

/**
 * The answer from the chosen country and the number typed: in E.164 form
 * once a country is chosen, as typed when the number starts with its own
 * `+` (or `00`), and as typed without a country, for the check to refuse.
 */
const toAnswer = (region: string, national: string): string | null => {
  const text = national.trim();
  if (!text) return null;
  const compact = compactPhoneNumber(text);
  if (compact.startsWith('+')) return compact;
  return region ? joinPhoneNumber(region, text) : text;
};

/** The number shown in the field: its country and the digits after the
 * calling code, or, when it is not in E.164 form, the saved text as it is. */
const fromAnswer = (value: string, preferred?: string) => {
  const parts = splitPhoneNumber(value, preferred);
  return parts ?? { region: preferred ?? '', national: value };
};

/**
 * Refuses a phone number that is not in E.164 form, unless it is the answer
 * the form was loaded with: an answer saved before numbers were checked is
 * still shown, and only held to the check once it is changed.
 */
export const internationalPhoneNumber = (
  value: unknown,
  _allValues?: unknown,
  meta?: Pick<FieldState<unknown>, 'initial'>,
) => {
  if (value === null || value === undefined || value === '') return undefined;
  if (meta && value === meta.initial) return undefined;
  if (isE164PhoneNumber(value)) return undefined;
  return typeof value === 'string' && !value.startsWith('+')
    ? translate('Choose a country code and enter the number.')
    : translate(
        'Enter a valid phone number: 8 to 15 digits including the country code.',
      );
};

/**
 * Whether `value` is an answer saved before phone numbers were checked and
 * not changed since: text that is not in E.164 form, as the form was loaded
 * with it. It may be kept as it is, but not submitted.
 */
export const isLegacyPhoneNumber = (value: unknown, initial: unknown) =>
  typeof value === 'string' &&
  value.trim() !== '' &&
  value === initial &&
  !isE164PhoneNumber(value);

/** What a form that submits phone numbers says of a legacy answer. */
export const legacyPhoneNumberHint = () =>
  translate('Enter this number with its country code to submit.');

/**
 * Refuses an unchanged answer saved before phone numbers were checked, for
 * a form that submits it: added to `internationalPhoneNumber`, which lets
 * such an answer be kept. The form shows it as a hint, not as an error
 * (see `isLegacyPhoneNumber`), until the number is changed.
 */
export const submittablePhoneNumber = (
  value: unknown,
  _allValues?: unknown,
  meta?: Pick<FieldState<unknown>, 'initial'>,
) =>
  meta && isLegacyPhoneNumber(value, meta.initial)
    ? legacyPhoneNumberHint()
    : undefined;

export interface InternationalPhoneNumberFieldProps {
  input: FieldRenderProps<any>['input'];
  meta: FieldRenderProps<any>['meta'];
  placeholder?: string;
  disabled?: boolean;
  /** The number box's name, where no label names the field (a table cell). */
  'aria-label'?: string;
  /** Shown as invalid for a reason of the form around it, such as a number
   * repeated from another row. */
  isInvalid?: boolean;
}

/**
 * A phone number as a country code chosen from a list and the number
 * dialled within that country, kept as one E.164 string (`+3725551234`).
 * A saved number that is not in that form is shown as it is, with no
 * country chosen.
 */
export const InternationalPhoneNumberField: FC<
  InternationalPhoneNumberFieldProps
> = ({
  input,
  meta,
  placeholder,
  disabled,
  'aria-label': ariaLabel,
  isInvalid: invalidHere,
}) => {
  const value = typeof input.value === 'string' ? input.value : '';
  // Named in the UI language; built again only when it changes.
  const locale = getDateLocale();
  const options = useMemo(() => getRegionNames(locale), [locale]);
  const [state, setState] = useState(() => fromAnswer(value));
  // The answer the fields stand for: a value set from outside (the saved
  // answer arriving, a reset) is shown anew, one typed here is not, so the
  // number keeps the spacing it was typed with.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setState(fromAnswer(value, state.region || undefined));
  }

  const update = (region: string, national: string) => {
    // A number typed with its own calling code picks its country, and the
    // code moves into the country select: the number box keeps only the
    // number within that country, never the code twice.
    const typedWithCode = /^(\+|00)/.test(national.trim());
    const typed = typedWithCode ? toAnswer('', national) : null;
    const parts = typed ? splitPhoneNumber(typed, region || undefined) : null;
    const next =
      typed && parts
        ? {
            region: parts.region,
            national: afterCallingCode(
              national,
              typed.length - 1 - parts.national.length,
            ),
          }
        : { region, national };
    const answer = toAnswer(next.region, next.national);
    setState(next);
    setShown(answer ?? '');
    input.onChange(answer);
  };

  // A country picked after a number was typed with its own calling code
  // wins: the code typed is dropped and the rest is read as the number
  // within the country picked.
  const pickRegion = (region: string) => {
    const rest = region ? stripCallingCode(state.national) : null;
    update(region, rest ?? state.national);
  };

  // An answer saved before numbers were checked is flagged by the form, as
  // a hint rather than an error, until it is changed.
  const isInvalid =
    !!invalidHere ||
    (meta.touched &&
      !!meta.error &&
      !isLegacyPhoneNumber(input.value, meta.initial));

  return (
    // Where the field is narrow (a phone, a table cell) the country code sits
    // above the number, so the number keeps the field's whole width. The
    // field's own width decides, not the page's: in a table cell the page is
    // wide while the cell is not.
    <div className="@container">
      <div className="flex flex-col gap-2 @min-[360px]:flex-row">
        <FieldScope>
          <NativeSelect
            aria-label={translate('Country code')}
            value={state.region}
            onChange={(e) => pickRegion(e.target.value)}
            onBlur={() => input.onBlur()}
            disabled={disabled}
            invalid={isInvalid && !state.region}
            containerClassName="@min-[360px]:w-48 @min-[360px]:shrink-0"
            data-testid="phone-country-code"
          >
            <option value="">{translate('Country code')}</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </FieldScope>
        <BaseInputField
          type="tel"
          name={input.name}
          value={state.national}
          onChange={(e) => update(state.region, e.target.value)}
          onBlur={(e) => input.onBlur(e)}
          onFocus={(e) => input.onFocus(e)}
          placeholder={placeholder}
          disabled={disabled}
          aria-label={ariaLabel}
          isInvalid={isInvalid}
          start={<PhoneIcon size={20} weight="bold" />}
          containerClassName="min-w-0 flex-1"
        />
      </div>
    </div>
  );
};
