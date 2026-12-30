import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  CallResourceTemplate,
  Proposal,
  proposalProposalsResourcesDestroy,
  proposalProposalsResourcesSet,
  PublicCall,
  RequestedResource,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';

import { invalidateProposalCanSubmit } from '../draft/useProposalCanSubmit';

/** The requests saved on a proposal, as the choice of templates reads them. */
export const savedRequestsKey = (proposalUuid: string) => [
  'proposalResources',
  proposalUuid,
];

/** Saves the chosen templates as the proposal's requests, dropping the rest. */
export const useSubmitProposalResourcesFromTemplates = (
  proposal: Proposal,
  selectedTemplates: CallResourceTemplate[],
  initialResources: RequestedResource[],
  showMessages = true,
) => {
  const queryClient = useQueryClient();

  const { showErrorResponse, showSuccess } = useNotify();

  const newSelections = useMemo(() => {
    if (!selectedTemplates?.length) return [];
    return selectedTemplates.filter((template) => {
      return !initialResources.some(
        (req) => req.call_resource_template === template.url,
      );
    });
  }, [selectedTemplates, initialResources]);

  const removedSelections = useMemo(() => {
    if (!initialResources?.length) return [];
    return initialResources.filter((req) => {
      return !selectedTemplates.some(
        (template) => template.url === req.call_resource_template,
      );
    });
  }, [selectedTemplates, initialResources]);

  const { mutate: saveSelections, isPending } = useMutation({
    mutationFn: async () => {
      const call = queryClient.getQueryData<PublicCall>([
        'publicCall',
        proposal.call_uuid,
      ]);

      if (!call?.resource_templates?.length) return;

      try {
        let success;
        let error;
        const sendRequests = async (promises) => {
          const results = await Promise.allSettled(promises);
          results.forEach((res) => {
            if (res.status === 'rejected') {
              // The first failure is the cause; later ones tend to follow it.
              error = error ?? res.reason;
            } else {
              success = true;
            }
          });
        };
        // Removals finish before any addition is sent: a single-selection call
        // refuses a second template while the replaced one is still there.
        await sendRequests(
          removedSelections.map((resource) =>
            proposalProposalsResourcesDestroy({
              path: { uuid: proposal.uuid, obj_uuid: resource.uuid },
            }),
          ),
        );
        // In single mode a failed removal would only make the addition fail
        // too, and hide why behind the backend's "remove the current one
        // first". Elsewhere additions do not depend on removals.
        if (!error || call.resource_template_selection_mode !== 'single') {
          await sendRequests(
            newSelections.map((resource) =>
              proposalProposalsResourcesSet({
                path: { uuid: proposal.uuid },
                body: { call_resource_template_uuid: resource.uuid },
              }),
            ),
          );
        }
        if (showMessages) {
          if (success) {
            showSuccess(translate('Resource requests has been updated.'));
          }
          if (error) {
            showErrorResponse(error, translate('Something went wrong'));
          }
        }
        // Refresh table
        queryClient.invalidateQueries({
          queryKey: ['table', 'ProposalResourcesList'],
        });
        // Refresh the proposal's resource list so the Resource requests step's
        // completion (resources_init) updates without a page reload.
        queryClient.invalidateQueries({
          queryKey: savedRequestsKey(proposal.uuid),
        });
        // Here rather than where the list reloads: that also fires on mount,
        // refetching the whole proposal for a verdict the page already has.
        invalidateProposalCanSubmit(queryClient, proposal.uuid);
      } catch (error) {
        if (showMessages)
          showErrorResponse(error, translate('Something went wrong'));
      }
    },
  });

  return {
    save: saveSelections,
    newCount: newSelections?.length ?? 0,
    removedCount: removedSelections?.length ?? 0,
    isPending,
  };
};
