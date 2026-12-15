import {
  proposalProposalsResourcePurchaseOrderSet,
  proposalProposalsResourcesPartialUpdate,
  proposalProposalsResourcesSet,
  proposalProposalsResourceSubmitAnswers,
} from 'waldur-js-client';

import { fileSerializer, formDataOptions } from '@/core/api';
import { ProposalResource } from '@/proposals/types';

interface ResourceRequestPayload {
  requested_offering_uuid: string;
  attributes: Record<string, unknown>;
  limits: Record<string, number>;
  purchase_order_reference: string;
}

export interface SaveResourceRequestArgs {
  proposalUuid: string;
  /** The request already saved -- being edited, or created by an earlier
   * attempt of this dialog -- or none for a new one. */
  requestUuid?: string;
  payload: ResourceRequestPayload;
  /** A purchase order document picked in the form, uploaded once the row
   * exists: a file cannot ride along with the JSON body. */
  attachment?: unknown;
  /** The answers to the questions the offering asks of each request. */
  answers?: Array<{ question_uuid: string; answer_data: unknown }>;
}

export type SaveResourceRequestResult =
  | { status: 'saved'; request: ProposalResource }
  /** The request is saved, its answers refused: `error` says why. */
  | { status: 'answers-refused'; request: ProposalResource; error: unknown };

/**
 * Save a resource request and then its answers, one flow for the wizard.
 *
 * The answers are kept by the request, so they are sent once it exists. If
 * they are refused the request stays saved and is returned with the error:
 * the caller edits that request on the next attempt (`requestUuid`) instead
 * of creating another. A refused request itself throws.
 */
export const saveResourceRequest = async ({
  proposalUuid,
  requestUuid,
  payload,
  attachment,
  answers,
}: SaveResourceRequestArgs): Promise<SaveResourceRequestResult> => {
  const response = requestUuid
    ? await proposalProposalsResourcesPartialUpdate({
        path: { uuid: proposalUuid, obj_uuid: requestUuid },
        body: payload,
      })
    : await proposalProposalsResourcesSet({
        path: { uuid: proposalUuid },
        body: payload,
      });
  const request = response.data as unknown as ProposalResource;
  if (attachment instanceof File) {
    await proposalProposalsResourcePurchaseOrderSet({
      path: { uuid: proposalUuid, obj_uuid: request.uuid },
      body: { attachment: fileSerializer(attachment) } as any,
      ...formDataOptions,
    });
  }
  if (answers?.length) {
    try {
      await proposalProposalsResourceSubmitAnswers({
        path: { uuid: proposalUuid, obj_uuid: request.uuid },
        body: answers as any,
      });
    } catch (error) {
      return { status: 'answers-refused', request, error };
    }
  }
  return { status: 'saved', request };
};
