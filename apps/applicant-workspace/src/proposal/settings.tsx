import { FC, PropsWithChildren, useMemo } from 'react';
import { OrderStartDateRow } from 'waldur-marketplace';
import { coreSetting, isFeatureOn } from 'waldur-projects';
import {
  RequestFormPartsProvider,
  RequestPresentationProvider,
} from 'waldur-proposals';

import { portalProposalUrl } from '../links';
import { useDeploymentConfig } from '../queries';

/** What scrolls in the app's frame, for the page's section links. */
export const SCROLL_PANE = '[data-slot=shell-scroll]';

/** The deployment's settings a proposal's page reads. */
export const useProposalSettings = () => {
  const { data: config } = useDeploymentConfig();
  return useMemo(() => {
    const on = (feature: string) => isFeatureOn(config ?? {}, feature);
    const core = <T,>(key: string) => coreSetting<T>(config ?? {}, key);
    // Left out unless the backend stores it; one that does not say is asked.
    const invited = core<string[]>('INVITATION_ALLOWED_FIELDS');
    return {
      presentation: {
        currency: core<string>('CURRENCY_NAME'),
        pricesConcealed: on('marketplace.conceal_prices'),
        callVocabulary: core('SERVICE_ACCESS_MODE') !== 'marketplace',
      },
      scienceDomainsEnabled: on('project.science_domain'),
      vatExcluded: !on('customer.show_invoices_with_vat'),
      asksStartDate: Boolean(core('ENABLE_ORDER_START_DATE')),
      showUsername: on('user.show_username'),
      asksGrantReason: on('marketplace.show_call_grant_reason'),
      mailFooter: core<string>('COMMON_FOOTER_TEXT'),
      onlyOneRole: Boolean(core('INVITATION_DISABLE_MULTIPLE_ROLES')),
      civilNumber:
        !on('invitations.conceal_civil_number') &&
        (!invited || invited.includes('civil_number'))
          ? {
              label: core<string>('INVITATION_CIVIL_NUMBER_LABEL'),
              required: on('invitations.civil_number_required'),
            }
          : undefined,
    };
  }, [config]);
};

/** Gives the shared cards the deployment's currency, prices and wording. A
 * dialog opens outside the page, so it needs this again. */
export const ProposalPresentation: FC<PropsWithChildren> = ({ children }) => (
  <RequestPresentationProvider value={useProposalSettings().presentation}>
    {children}
  </RequestPresentationProvider>
);

/** The same for the resource request dialog, which also asks for a start
 * date, and sends to the portal for a provider's own option fields. */
export const RequestFormSettings: FC<
  PropsWithChildren<{ proposalUuid: string }>
> = ({ proposalUuid, children }) => {
  const { vatExcluded, asksStartDate } = useProposalSettings();
  const parts = useMemo(
    () => ({
      vatExcluded,
      renderStartDate: asksStartDate
        ? (offering) => <OrderStartDateRow offering={offering} />
        : undefined,
      portalHref: portalProposalUrl(proposalUuid),
    }),
    [vatExcluded, asksStartDate, proposalUuid],
  );
  return (
    <ProposalPresentation>
      <RequestFormPartsProvider value={parts}>
        {children}
      </RequestFormPartsProvider>
    </ProposalPresentation>
  );
};
