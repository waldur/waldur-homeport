import { ComponentType, createContext, ReactNode, useContext } from 'react';
import {
  Offering,
  OfferingOptions,
  PublicOfferingDetails,
} from 'waldur-js-client';
import { OptionsForm } from 'waldur-marketplace';

export interface RequestOptionsProps {
  options: OfferingOptions;
  offeringUuid?: string;
  /** The option that holds the model selection, which also offers All models. */
  allModelsOption?: string;
}

/** What a frontend brings to the resource request form. */
export interface RequestFormParts {
  /** Prices come without VAT, which the tooltip beside them says. */
  vatExcluded: boolean;
  /** Asks for the start date, above the subscription period. */
  renderStartDate?: (offering: PublicOfferingDetails | Offering) => ReactNode;
  /** The fields of the offering's options, with those of its provider. */
  Options: ComponentType<RequestOptionsProps>;
}

// Not asked for in a request: a secret would be stored with the other values,
// and a reference needs a project, which a proposal does not have yet.
const OMITTED_TYPES = ['resource_reference', 'secret'];

const PlainOptions = ({ options, allModelsOption }: RequestOptionsProps) => (
  <OptionsForm
    options={options}
    allModelsOption={allModelsOption}
    orderForm
    omittedTypes={OMITTED_TYPES}
  />
);

const RequestFormPartsContext = createContext<RequestFormParts>({
  vatExcluded: false,
  Options: PlainOptions,
});

export const RequestFormPartsProvider = RequestFormPartsContext.Provider;

export const useRequestFormParts = () => useContext(RequestFormPartsContext);
