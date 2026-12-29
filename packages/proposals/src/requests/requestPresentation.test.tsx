import { render, screen } from '@testing-library/react';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { PurchaseOrderFields } from './PurchaseOrderFields';
import { RequestedResourceCostLabel } from './RequestedResourceCostLabel';
import {
  RequestPresentation,
  RequestPresentationProvider,
} from './requestPresentation';

const renderWith = (
  children: JSX.Element,
  overrides: Partial<RequestPresentation> = {},
) =>
  render(
    <RequestPresentationProvider
      value={{
        currency: 'USD',
        pricesConcealed: false,
        callVocabulary: true,
        ...overrides,
      }}
    >
      {children}
    </RequestPresentationProvider>,
  );

const cost = { monthly: 10, oneTime: 0, known: true };
const purchaseOrder = (
  <Form
    onSubmit={() => undefined}
    render={() => <PurchaseOrderFields isRequired />}
  />
);

describe('RequestPresentationProvider', () => {
  it("shows a cost in the deployment's currency", () => {
    renderWith(<RequestedResourceCostLabel cost={cost} />);
    expect(screen.getByText('$10.00')).toBeInTheDocument();
  });

  it('shows no cost where prices are hidden', () => {
    const { container } = renderWith(
      <RequestedResourceCostLabel cost={cost} />,
      { pricesConcealed: true },
    );
    expect(container).toHaveTextContent(/^—$/);
  });

  it('names a proposal where calls are shown', () => {
    renderWith(purchaseOrder);
    expect(
      screen.getByText(/before submitting the proposal\./),
    ).toBeInTheDocument();
  });

  it('names an access request where they are not', () => {
    renderWith(purchaseOrder, { callVocabulary: false });
    expect(
      screen.getByText(/before submitting the access request\./),
    ).toBeInTheDocument();
  });
});
