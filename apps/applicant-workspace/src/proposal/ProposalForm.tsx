import { useQueryClient } from '@tanstack/react-query';
import { ComponentProps, PropsWithChildren, useCallback } from 'react';
import { USER_SESSION_PREFIX } from 'waldur-auth-core';
import { formatJsx, translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import {
  clearKeptInTab,
  createProposalSteps,
  DeleteDraftButton,
  ProposalDraftForm,
  ProposalSidebar,
  ProposalStepsCall,
} from 'waldur-proposals';
import { useCurrentUser } from 'waldur-shell';
import { StepperLayout, TextLink } from 'waldur-ui';

import { portal } from '../links';
import { proposalKey } from '../queries';
import { block, navigate, pageHref, replace } from '../router';

import { FormCard, SECTIONS } from './sections';
import { SCROLL_PANE, useProposalSettings } from './settings';

/** Where what is typed in a proposal and not saved yet is kept in the tab. */
export const proposalDraftKey = (userUuid: string, proposalUuid: string) =>
  `${USER_SESSION_PREFIX}applicant-workspace/proposal-draft:${userUuid}:${proposalUuid}`;

const LAYOUT: ComponentProps<typeof ProposalDraftForm>['Layout'] = {
  Container: ({ children }: PropsWithChildren) => (
    <StepperLayout.Container className="pb-0">
      {children}
    </StepperLayout.Container>
  ),
  Body: StepperLayout.Body,
  Sidebar: StepperLayout.Aside,
};

const Terms = () => (
  <p className="mt-1.5 mb-0 text-center text-sm text-quinary">
    {translate(
      'By ordering, you agree to the platform <tos>terms of service</tos> and <pp>privacy policy</pp>.',
      {
        tos: (text: string) => (
          <TextLink to={portal.page('/tos/')}>{text}</TextLink>
        ),
        pp: (text: string) => (
          <TextLink to={portal.page('/privacy/')}>{text}</TextLink>
        ),
      },
      formatJsx,
    )}
  </p>
);

const ProgressSidebar: ComponentProps<typeof ProposalDraftForm>['Sidebar'] = (
  props,
) => (
  <ProposalSidebar
    {...props}
    scrollContainer={SCROLL_PANE}
    footer={<Terms />}
  />
);

/** A draft being written, or a proposal sent back for changes: the form the
 * portal shows, in this app's page. */
export const ProposalForm = ({
  proposal,
  call,
  refetch,
  canSubmit,
}: {
  proposal: Proposal;
  call?: ProposalStepsCall;
  refetch(): unknown;
  /** Whether the user may submit, not only edit. */
  canSubmit: boolean;
}) => {
  const queryClient = useQueryClient();
  const userUuid = useCurrentUser()?.uuid;
  const keepInTab = userUuid && proposalDraftKey(userUuid, proposal.uuid);
  const { scienceDomainsEnabled } = useProposalSettings();
  const createSteps = useCallback<
    ComponentProps<typeof ProposalDraftForm>['createSteps']
  >(
    (stepsCall, options) =>
      createProposalSteps(stepsCall, {
        ...options,
        scienceDomainsEnabled,
        components: SECTIONS,
      }),
    [scienceDomainsEnabled],
  );
  // To the list, as in the portal: staying would swap the form for the page
  // that reads it.
  const onSubmitted = useCallback(() => {
    navigate(pageHref('proposals'));
    queryClient.invalidateQueries({ queryKey: proposalKey(proposal.uuid) });
  }, [queryClient, proposal.uuid]);
  return (
    <ProposalDraftForm
      proposal={proposal}
      call={call}
      refetch={refetch}
      canSubmitProposal={canSubmit}
      scienceDomainsEnabled={scienceDomainsEnabled}
      createSteps={createSteps}
      cardComponent={FormCard}
      Layout={LAYOUT}
      scrollContainer={SCROLL_PANE}
      Sidebar={ProgressSidebar}
      block={block}
      onSubmitted={onSubmitted}
      keepInTab={keepInTab}
      autosave
      deleteAction={
        <DeleteDraftButton
          proposal={proposal}
          // Not asked about unsaved changes, and Back does not return to it.
          onDeleted={() => {
            clearKeptInTab(keepInTab);
            replace(pageHref('proposals'));
          }}
        />
      }
    />
  );
};
