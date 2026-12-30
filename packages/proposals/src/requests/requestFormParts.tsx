import { ComponentType, createContext, ReactNode, useContext } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  Offering,
  OfferingOptions,
  PublicOfferingDetails,
} from 'waldur-js-client';
import { getUnsupportedOptions, OptionsForm } from 'waldur-marketplace';
import { AlertItem, ExternalTextLink } from 'waldur-ui';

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
  /** The fields of the offering's options, with those of its provider. Without
   * it, the shared ones, or the link to the portal where they do not do. */
  Options?: ComponentType<RequestOptionsProps>;
  /** The proposal in the portal, for a frontend without `Options`. */
  portalHref?: string;
}

// Not asked for in a request: a secret would be stored with the other values,
// and a reference needs a project, which a proposal does not have yet.
const OMITTED_TYPES = ['resource_reference', 'secret'];

const RequestFormPartsContext = createContext<RequestFormParts>({
  vatExcluded: false,
});

export const RequestFormPartsProvider = RequestFormPartsContext.Provider;

export const useRequestFormParts = () => useContext(RequestFormPartsContext);

/**
 * The options of an offering, with the shared fields alone. One with an option
 * of a type they do not cover (a Kubernetes cluster, an OpenStack tenant) is
 * left to the portal whole, as whether an option applies may depend on the
 * others. The request can be saved without them, and is not complete until then.
 */
export const PlainRequestOptions = ({
  options,
  allModelsOption,
}: RequestOptionsProps) => {
  const { portalHref } = useRequestFormParts();
  const unsupported = getUnsupportedOptions(options, {
    allModelsOption,
    omittedTypes: OMITTED_TYPES,
  });
  if (unsupported.length) {
    return (
      <AlertItem
        type="floating"
        title={translate("Fill in this offering's options in the portal")}
        body={translate(
          'Not available here: {options}. Save the request first, then edit it in the portal.',
          { options: unsupported.map((option) => option.label).join(', ') },
        )}
        actions={
          portalHref ? (
            <ExternalTextLink href={portalHref}>
              {translate('Open the proposal in the portal')}
            </ExternalTextLink>
          ) : undefined
        }
      />
    );
  }
  return (
    <OptionsForm
      options={options}
      allModelsOption={allModelsOption}
      orderForm
      omittedTypes={OMITTED_TYPES}
    />
  );
};
