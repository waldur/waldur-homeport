import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import {
  ArchivedCallContext,
  canEditProposal,
  canSubmitProposal,
  ChangeRequestNotice,
  getArchivedCallNoticeBody,
  getOpenChangeRequests,
  isCallArchived,
  isOnProposalTeam,
  isRowOfArchivedCall,
  ProposalBadge,
  WorkflowTimeline,
} from 'waldur-proposals';
import { AlertItem, EmptyState, ExternalTextLink } from 'waldur-ui';

import { isDoneHere, portalProposalUrl, taskUrl } from '../links';
import { ProposalForm } from '../proposal/ProposalForm';
import { ProposalSummary } from '../proposal/ProposalSummary';
import {
  ProposalPresentation,
  useProposalSettings,
} from '../proposal/settings';
import {
  useApplicantTasks,
  useDeploymentConfig,
  useProposal,
  useProposalCall,
  useProposalViewer,
} from '../queries';
import { pageHref } from '../router';

const PortalLink = ({ proposalUuid }: { proposalUuid: string }) => (
  <ExternalTextLink href={portalProposalUrl(proposalUuid)}>
    {translate('Open in the portal')}
  </ExternalTextLink>
);

/** What waits for the user on this proposal and is done in the portal. */
const PortalTasks = ({ proposalUuid }: { proposalUuid: string }) => {
  const tasks = useApplicantTasks().data?.filter(
    (task) => task.proposal_uuid === proposalUuid && !isDoneHere(task),
  );
  return (
    <>
      {tasks?.map((task) => (
        <AlertItem
          key={task.key}
          variant="warning"
          type="floating"
          title={task.needed_label}
          body={translate('This is done in the portal.')}
          actions={
            <ExternalTextLink href={taskUrl(task)}>
              {translate('Open in the portal')}
            </ExternalTextLink>
          }
        />
      ))}
    </>
  );
};

const ProposalContent = ({
  proposal,
  refetch,
}: {
  proposal: Proposal;
  refetch(): unknown;
}) => {
  const { viewer } = useProposalViewer();
  const { data: call } = useProposalCall(proposal.call_uuid);
  const { presentation } = useProposalSettings();
  const isDraft = proposal.state === 'draft';
  const changeRequests = getOpenChangeRequests(proposal);
  const archived = isCallArchived(call) || isRowOfArchivedCall(proposal);
  const canEdit = canEditProposal(viewer, proposal);
  const isOpen = (isDraft || changeRequests.length > 0) && canEdit && !archived;
  return (
    <ArchivedCallContext.Provider value={archived}>
      {archived ? (
        <AlertItem
          variant="info"
          type="floating"
          title={translate('This call is archived')}
          body={getArchivedCallNoticeBody()}
        />
      ) : null}
      <PortalTasks proposalUuid={proposal.uuid} />
      {isDraft ? null : (
        <WorkflowTimeline
          proposal={proposal}
          evaluationStart={call?.evaluation_start}
          isApplicant
          callVocabulary={presentation.callVocabulary}
          showSteps={presentation.callVocabulary}
        />
      )}
      {isOpen ? (
        <ProposalForm
          proposal={proposal}
          call={call}
          refetch={refetch}
          canSubmit={canSubmitProposal(viewer, proposal)}
        />
      ) : (
        <>
          {changeRequests.length > 0 ? (
            <ChangeRequestNotice
              changeRequests={changeRequests}
              callUuid={proposal.call_uuid}
            />
          ) : null}
          <ProposalSummary proposal={proposal} refetch={refetch} />
        </>
      )}
    </ArchivedCallContext.Provider>
  );
};

/**
 * One proposal of the user's: the form while it is a draft or sent back for
 * changes and the user may edit it, else what was asked for and awarded, to
 * read and answer. The response to reviews and released reports are the
 * portal's.
 * Someone who is not on its team is sent there too: staff, or the call's.
 */
export const ProposalPage = ({ proposalUuid }: { proposalUuid: string }) => {
  const proposal = useProposal(proposalUuid);
  const call = useProposalCall(proposal.data?.call_uuid);
  const config = useDeploymentConfig();
  const user = useProposalViewer();
  const { presentation } = useProposalSettings();
  const { data } = proposal;
  const isLoading =
    proposal.isLoading || call.isLoading || config.isLoading || user.isLoading;
  const onTeam =
    Boolean(data && user.viewer) && isOnProposalTeam(user.viewer, data);

  return (
    <Page>
      <PageHeader
        breadcrumbs={[
          {
            key: 'proposals',
            text: translate('My proposals'),
            to: pageHref('proposals'),
          },
          ...(data ? [{ key: 'proposal', text: data.name, active: true }] : []),
        ]}
        title={data?.name ?? translate('Proposal')}
        badge={data ? <ProposalBadge state={data.state} /> : null}
        description={
          onTeam && data.state !== 'draft' && presentation.callVocabulary
            ? translate(
                'The response to reviews and released reports are in the portal.',
              )
            : null
        }
        actions={onTeam ? <PortalLink proposalUuid={proposalUuid} /> : null}
      />
      <QueryState
        query={{
          isLoading,
          // A failed refetch keeps the page it had loaded.
          isError:
            proposal.isLoadingError ||
            call.isLoadingError ||
            config.isLoadingError ||
            user.isError,
          refetch: () =>
            Promise.all([
              proposal.refetch(),
              config.refetch(),
              user.refetch(),
              ...(data ? [call.refetch()] : []),
            ]),
        }}
        errorTitle={translate('Could not load the proposal')}
        isEmpty={!onTeam}
        empty={
          data ? (
            <EmptyState
              title={translate('You are not on the team of this proposal')}
              message={translate(
                'This app is for the people who apply. Open the proposal in the portal instead.',
              )}
              action={<PortalLink proposalUuid={proposalUuid} />}
            />
          ) : (
            <EmptyState
              title={translate('Proposal not found')}
              message={translate('It does not exist, or is not open to you.')}
            />
          )
        }
      >
        {() => (
          <ProposalPresentation>
            <ProposalContent proposal={data} refetch={proposal.refetch} />
          </ProposalPresentation>
        )}
      </QueryState>
    </Page>
  );
};
