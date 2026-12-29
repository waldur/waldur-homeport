import { createContext, useContext } from 'react';

/** How the deployment presents a resource request. */
export interface RequestPresentation {
  /** The deployment's currency (`CURRENCY_NAME`). */
  currency: string;
  /** Prices are hidden on this deployment. */
  pricesConcealed: boolean;
  /**
   * Whether the applicant may read about calls and proposals. A deployment
   * without a calls section says "access request" instead.
   */
  callVocabulary: boolean;
}

const RequestPresentationContext = createContext<RequestPresentation>({
  currency: '',
  pricesConcealed: false,
  callVocabulary: true,
});

export const RequestPresentationProvider = RequestPresentationContext.Provider;

export const useRequestPresentation = () =>
  useContext(RequestPresentationContext);
