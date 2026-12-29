import { createContext, useCallback, useContext } from 'react';
import { formatAmount } from 'waldur-i18n-runtime';

/** The currency the plan's rows show prices in, given to TabbedPlanComponents. */
const PlanCurrencyContext = createContext<string>('');

export const PlanCurrencyProvider = PlanCurrencyContext.Provider;

export const usePlanCurrency = () => useContext(PlanCurrencyContext);

export const useFormatPlanPrice = () => {
  const currency = usePlanCurrency();
  return useCallback(
    (value: number) => formatAmount(value, currency),
    [currency],
  );
};
