import { FC } from 'react';
import {
  ComplianceCardView,
  ComplianceFormStep,
  ProjectDetailsCard,
  ProposalOverviewCard,
  ProposalStepComponents,
  ProposalTeamCard,
  RequestAnswersDialog,
  RequestAnswersDialogProps,
  ResourceRequestFormDialogProps,
  ResourceRequestsStep,
} from 'waldur-proposals';
import { lazyComponent } from 'waldur-shell';
import { StepComponentProps } from 'waldur-wizard';

import { ProposalTeam } from './ProposalTeam';
import {
  ProposalPresentation,
  RequestFormSettings,
  useProposalSettings,
} from './settings';

const SharedRequestFormDialog = lazyComponent(() =>
  import('waldur-proposals').then((module) => ({
    default: module.ResourceRequestFormDialog,
  })),
);

const RequestFormDialog: FC<ResourceRequestFormDialogProps> = (props) => (
  <RequestFormSettings proposalUuid={props.resolve.proposal.uuid}>
    <SharedRequestFormDialog {...props} />
  </RequestFormSettings>
);

const TemplateAnswersDialog: FC<RequestAnswersDialogProps> = (props) => (
  <ProposalPresentation>
    <RequestAnswersDialog {...props} />
  </ProposalPresentation>
);

/** What every section that folds is told by the form. */
interface FoldingCard {
  isCompleted: boolean;
  isRequired?: boolean;
  isOpen: boolean;
  onToggle(isOpen: boolean): void;
}

const cardProps = (params: StepComponentProps['params']): FoldingCard => ({
  isCompleted: params.isCompleted,
  isRequired: params.isRequired,
  isOpen: params.isOpen,
  onToggle: params.onToggle,
});

const Overview: FC<StepComponentProps> = ({ id, params }) => (
  <ProposalOverviewCard id={id} proposal={params.proposal} />
);

const ProjectDetails: FC<StepComponentProps> = ({ id, params }) => (
  <ProjectDetailsCard
    {...cardProps(params)}
    id={id}
    proposal={params.proposal}
    call={params.call}
    scienceDomainsEnabled={useProposalSettings().scienceDomainsEnabled}
    values={params.values}
    isOwnProject
    refusedDocuments={params.refusedDocuments}
    refetch={params.refetch}
  />
);

/** A card of a call's application form that has sections. */
export const FormCard: FC<StepComponentProps> = ({ params }) => (
  <ComplianceCardView
    {...cardProps(params)}
    card={params.card}
    values={params.values}
    answerErrors={params.answerErrors}
  />
);

const Resources: FC<StepComponentProps> = ({ id, params }) => (
  <ResourceRequestsStep
    isCompleted={params.isCompleted}
    isRequired={params.isRequired}
    isOpen={params.isOpen}
    onToggle={params.onToggle}
    id={id}
    proposal={params.proposal}
    change={params.change}
    resourceCount={params.values?.resources_init?.length || 0}
    FormDialog={RequestFormDialog}
    AnswersDialog={TemplateAnswersDialog}
  />
);

const Team: FC<StepComponentProps> = ({ id, params }) => (
  <ProposalTeamCard
    {...cardProps(params)}
    id={id}
    memberCount={params.values?.users?.length || 0}
  >
    <ProposalTeam
      proposal={params.proposal}
      onMembersLoad={(members) => params.change('users', members)}
    />
  </ProposalTeamCard>
);

/** What draws each section of the form. */
export const SECTIONS: ProposalStepComponents = {
  general: Overview,
  project: ProjectDetails,
  compliance: ComplianceFormStep,
  resources: Resources,
  team: Team,
};
