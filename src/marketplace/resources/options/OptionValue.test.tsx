import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ENV } from '@/core/config';
import { summarizeOptionValues } from '@/marketplace/common/optionSummary';

import { formatOptionValue, OptionValue } from './OptionValue';

const MONEY = { type: 'money', label: 'Budget' } as any;

describe("option values in the portal's currency", () => {
  const plugins = ENV.plugins;
  beforeEach(() => {
    ENV.plugins = { WALDUR_CORE: { CURRENCY_NAME: 'EUR' } } as any;
  });
  afterEach(() => {
    ENV.plugins = plugins;
  });

  it('spells an amount of money', () => {
    expect(formatOptionValue(MONEY, 12.5)).toBe('€12.50');
    expect(
      render(<OptionValue option={MONEY} value={12.5} />).container,
    ).toHaveTextContent('€12.50');
    expect(
      summarizeOptionValues(
        { order: ['budget'], options: { budget: MONEY } } as any,
        { budget: 12.5 },
      ),
    ).toEqual([{ key: 'budget', label: 'Budget', value: '€12.50' }]);
  });
});
