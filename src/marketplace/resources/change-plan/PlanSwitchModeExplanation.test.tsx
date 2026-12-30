import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import {
  PlanSwitchModeExplanation,
  SecondMonthlyFeeNotice,
} from './PlanSwitchModeExplanation';

describe('PlanSwitchModeExplanation', () => {
  it('renders nothing when both plans bill the same way', () => {
    const { container } = renderWithProviders(
      <PlanSwitchModeExplanation
        currentMode="limit"
        targetMode="limit"
        currentPlanName="A"
        targetPlanName="B"
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('explains a limit to usage switch', () => {
    renderWithProviders(
      <PlanSwitchModeExplanation
        currentMode="limit"
        targetMode="usage"
        currentPlanName="Reserved"
        targetPlanName="Pay as you go"
      />,
    );
    expect(
      screen.getByText(/Switching from limit-based to usage-based billing/),
    ).toBeInTheDocument();
  });

  it('lists the billed limits for a usage to limit switch', () => {
    renderWithProviders(
      <PlanSwitchModeExplanation
        currentMode="usage"
        targetMode="limit"
        currentPlanName="Pay as you go"
        targetPlanName="Reserved"
        billedLimits={[
          {
            type: 'cores',
            name: 'Cores',
            limit: 4,
            measured_unit: 'cores',
            price: 10,
            subTotal: 40,
          },
        ]}
        concealPrices
      />,
    );
    expect(
      screen.getByText(/Switching from usage-based to limit-based billing/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Cores: 4 cores/)).toBeInTheDocument();
  });

  it('uses the generic sentence with labels for other pairs', () => {
    renderWithProviders(
      <PlanSwitchModeExplanation
        currentMode="prepaid"
        targetMode="usage"
        currentPlanName="Annual"
        targetPlanName="Pay as you go"
      />,
    );
    expect(
      screen.getByText(
        'The billing model changes from Prepaid to Usage-based on the day of the switch.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/limit-based to usage-based/)).toBeNull();
  });
});

describe('SecondMonthlyFeeNotice', () => {
  const TITLE = "This month's fee is charged under both plans";
  const renderNotice = (props = {}) =>
    renderWithProviders(
      <SecondMonthlyFeeNotice
        currentPlanName="VPC"
        targetPlanName="VPC with GPUs"
        currentFee={150}
        targetFee={160}
        {...props}
      />,
    );

  it('names both monthly fees', () => {
    renderNotice();
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(screen.getByText(/150\.00.*160\.00/)).toBeInTheDocument();
  });

  it('leaves the amounts out when prices are hidden', () => {
    renderNotice({ concealPrices: true });
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(screen.queryByText(/\.00/)).toBeNull();
  });

  it('is absent when one of the plans has no monthly fee', () => {
    renderNotice({ currentFee: 0 });
    expect(screen.queryByText(TITLE)).toBeNull();
  });
});
