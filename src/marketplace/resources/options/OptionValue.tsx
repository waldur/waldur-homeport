import { ComponentProps, FC } from 'react';

import {
  formatOptionValue as sharedFormatOptionValue,
  OptionValue as SharedOptionValue,
} from 'waldur-marketplace';

import { ENV } from '@/core/config';

const getCurrency = () => ENV.plugins?.WALDUR_CORE?.CURRENCY_NAME;

/** The shared formatter, with this portal's currency. */
export const formatOptionValue = (
  option: Parameters<typeof sharedFormatOptionValue>[0],
  value,
) => sharedFormatOptionValue(option, value, getCurrency());

/** The shared component, with this portal's currency. */
export const OptionValue: FC<
  Omit<ComponentProps<typeof SharedOptionValue>, 'currency'>
> = (props) => <SharedOptionValue {...props} currency={getCurrency()} />;
