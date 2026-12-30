import { useQueryClient } from '@tanstack/react-query';
import {
  ComponentType,
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { AccordionCard, LoadingErred } from 'waldur-ui';

import { StepHeaderContent } from '../applicationForm/StepHeaderContent';
import { invalidateProposalCanSubmit } from '../draft/useProposalCanSubmit';
import { usePublicCall } from '../publicCall';
import { proposalResourceRowsKey } from '../useProposalResourceRows';

import { AddResourceRequestButton } from './AddResourceRequestButton';
import { RequestChangeProps } from './applicantChange';
import { BlockSpinner } from './BlockSpinner';
import { invalidateRequestAnswers } from './requestAnswers';
import { RequestAnswersDialogProps } from './RequestAnswersDialog';
import { ResourceRequestsTable } from './ResourceRequestsTable';
import { ResourceRequestTemplates } from './ResourceRequestTemplates';
import { ProposalResource } from './types';

interface ResourceRequestsStepProps extends RequestChangeProps {
  id?: string;
  proposal: Proposal;
  /** Sets a field of the proposal's form: the requests, once they load. */
  change?(field: string, value: unknown): void;
  /** How many resources are requested, for the card's header. */
  resourceCount: number;
  readOnly?: boolean;
  isCompleted?: boolean;
  isRequired?: boolean;
  isOpen?: boolean;
  onToggle?(): void;
  /** On the title row of a read-only card, in place of the Add button. */
  readOnlyActions?: ReactNode;
  /** About every request, below the table. */
  comments?: ReactNode;
  /** The questions of a request made from a template (`RequestAnswersDialog`),
   * inside what the frontend adds to it. */
  AnswersDialog: ComponentType<RequestAnswersDialogProps>;
}

/**
 * The proposal form's Resource requests: a card with the resources asked for,
 * or the choice of the call's templates.
 */
export const ResourceRequestsStep: FC<ResourceRequestsStepProps> = ({
  id,
  proposal,
  change,
  resourceCount,
  readOnly,
  isCompleted,
  isRequired,
  isOpen,
  onToggle,
  readOnlyActions,
  comments,
  AnswersDialog,
  FormDialog,
  confirmChange,
  changeNote,
}) => {
  const [resourceRequests, setResourceRequests] = useState<ProposalResource[]>(
    [],
  );
  // A ref, not state: passing the table's own fetch through setState would run
  // it as an updater, and the button needs a handle that never goes stale.
  const reloadTableRef = useRef<() => void>(undefined);
  const handleTableReady = useCallback((fetch: () => void) => {
    reloadTableRef.current = fetch;
  }, []);
  const queryClient = useQueryClient();
  // Every add, edit and delete comes through here — the one place that knows
  // the summary's list, and with it the backend's submit verdict, has moved
  // on. Invalidating from the table's onFetch instead fired on the first load
  // and on every page change, so each visit paged through the whole list
  // twice before showing a total.
  const refetchTable = useCallback(() => {
    reloadTableRef.current?.();
    queryClient.invalidateQueries({
      queryKey: proposalResourceRowsKey(proposal.uuid),
    });
    invalidateProposalCanSubmit(queryClient, proposal.uuid);
    invalidateRequestAnswers(queryClient, proposal.uuid);
  }, [queryClient, proposal.uuid]);

  // Only the templates branch and the Add button read this; the table below
  // renders from the proposal's own resources.
  const { data: call } = usePublicCall(proposal.call_uuid);

  const choosesTemplates =
    Boolean(call?.resource_templates?.length) && !readOnly;
  // The templates the proposal's round may request.
  const roundCall = usePublicCall(
    proposal.call_uuid,
    proposal.round?.uuid,
    choosesTemplates,
  );

  // Memoize onFetch to prevent infinite re-render loops
  // (onFetch is in useTableQuery's useEffect dependency array)
  const handleFetch = useCallback(
    (rows: ProposalResource[]) => {
      if (change) {
        setResourceRequests([...rows]);
        change('resources', rows);
        change('resources_init', [...rows]);
      }
    },
    [change],
  );

  // If the call has resource templates, change 'resources' field so that the values correspond to the templates.
  useEffect(() => {
    if (call?.resource_templates?.length && resourceRequests.length) {
      const selectedTemplates = resourceRequests.map((req) =>
        call.resource_templates.find(
          (template) => template.url === req.call_resource_template,
        ),
      );
      change('resources', [...selectedTemplates]);
    }
  }, [resourceRequests, call]);

  return (
    <AccordionCard
      id={id}
      title={translate('Resource requests')}
      // Read, by a reviewer, it is the proposal's; edited, the applicant's.
      subtitle={
        readOnly
          ? translate('Resources requested for this proposal.')
          : translate('Resources requested for your project.')
      }
      isOpen={isOpen}
      onToggle={onToggle}
      actions={
        // On the title row rather than in a toolbar of its own: the step is one
        // card, and a second bar under the divider only pushed the table down.
        <div className="flex items-center gap-3">
          {readOnly ? (
            readOnlyActions
          ) : call?.resource_templates?.length ? null : (
            <AddResourceRequestButton
              proposal={proposal}
              refetch={refetchTable}
              FormDialog={FormDialog}
              confirmChange={confirmChange}
            />
          )}
          <StepHeaderContent
            isCompleted={isCompleted}
            isRequired={isRequired}
            metadata={
              resourceCount > 0
                ? // Whole strings per form rather than a noun after a number:
                  // inflected languages do not take "{count} resource(s)".
                  resourceCount === 1
                  ? translate('{count} resource', { count: resourceCount })
                  : translate('{count} resources', { count: resourceCount })
                : undefined
            }
          />
        </div>
      }
    >
      {choosesTemplates && roundCall.isLoading ? (
        <BlockSpinner />
      ) : choosesTemplates && !roundCall.data ? (
        <LoadingErred loadData={roundCall.refetch} />
      ) : choosesTemplates ? (
        <ResourceRequestTemplates
          call={call}
          roundTemplates={roundCall.data.resource_templates}
          proposal={proposal}
          change={change}
          AnswersDialog={AnswersDialog}
          comments={comments}
        />
      ) : (
        <ResourceRequestsTable
          proposal={proposal}
          offerings={call?.offerings}
          onFetch={handleFetch}
          readOnly={readOnly}
          onTableReady={handleTableReady}
          refetch={refetchTable}
          FormDialog={FormDialog}
          confirmChange={confirmChange}
          changeNote={changeNote}
        >
          {comments}
        </ResourceRequestsTable>
      )}
    </AccordionCard>
  );
};
