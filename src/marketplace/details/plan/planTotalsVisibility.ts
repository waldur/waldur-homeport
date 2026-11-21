import { createContext, useContext } from 'react';

/**
 * Whether the plan editor states what the chosen quantities add up to: the
 * row totals, the period prices beside them and the plan total. Its own sums
 * take a 30-day month and know nothing of volume discounts or campaigns, so a
 * surface with an authoritative estimate of its own (the infosystem scenario
 * builder) hides them and keeps the inputs, bounds and per-unit prices.
 * Visible by default, as the order form has it.
 */
const PlanTotalsVisibilityContext = createContext<boolean>(true);

export const PlanTotalsVisibilityProvider =
  PlanTotalsVisibilityContext.Provider;

export const usePlanTotalsVisible = () =>
  useContext(PlanTotalsVisibilityContext);
