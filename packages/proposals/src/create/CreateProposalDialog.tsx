import { PlusCircleIcon } from '@phosphor-icons/react';
import { FC, ReactNode, useEffect, useMemo } from 'react';
import { Form } from 'react-final-form';
import { required, StringGroup, SubmitButton } from 'waldur-form';
import { formatJsxTemplate, translate } from 'waldur-i18n-runtime';
import {
  NestedRound,
  Offering,
  proposalProposalsCreate,
  proposalProposalsResourcesSet,
  PublicCall,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import {
  checkProjectNameRegex,
  getProjectNameRestrictionHint,
  ProjectCreateConfig,
} from 'waldur-projects';
import { useManagedMutation } from 'waldur-shell';
import { CloseDialogButton, ModalDialog, PropertyList } from 'waldur-ui';

import { useCallFieldLabels } from '../configuration/callFieldLabels';
import { PROPOSAL_FIELD_MAX_LENGTH } from '../configuration/projectDetailsFields';
import { getFieldLabel } from '../configuration/proposalFieldCopy';
import {
  CallNameRow,
  RoundDeadlineRow,
  RoundReferenceRow,
} from '../facts/ProposalFactRows';

import { getProposalProjectName } from './proposalProjectName';

interface FormData {
  name: string;
}

export interface CreateProposalDialogProps {
  resolve: {
    round: Pick<NestedRound, 'uuid' | 'name'> & Partial<NestedRound>;
    call: Pick<PublicCall, 'uuid' | 'name'> &
      Partial<
        Pick<
          PublicCall,
          | 'slug'
          | 'backend_id'
          | 'project_name_template'
          | 'fixed_duration_in_days'
          | 'offerings'
          | 'resource_templates'
        >
      >;
    /** When set, the offering is attached to the new proposal as a resource request. */
    offering?: Offering;
    /** The deployment's configuration: its project-name pattern. */
    config: ProjectCreateConfig;
    /**
     * Whether the applicant may read about calls and proposals. A deployment
     * without a calls section says "access request" instead.
     */
    callVocabulary?: boolean;
    /** What the frontend says above the form. */
    notice?: ReactNode;
    /** The proposal exists: open it. */
    onCreated(proposalUuid: string): void;
  };
}

/**
 * Starts a proposal in a call's round. It asks only for the name; the rest is
 * the proposal's own form.
 */
export const CreateProposalDialog: FC<CreateProposalDialogProps> = (props) => {
  const { config, callVocabulary = true, notice, onCreated } = props.resolve;
  const labels = useCallFieldLabels(props.resolve.call.uuid);
  const { showError, showErrorResponse, showInfo } = useNotify();

  // The call's entry for this offering: it carries the plan and components the
  // amounts are priced against, and the call manager's purchase-order setting.
  const requestedOffering = useMemo(() => {
    const offering = props.resolve.offering;
    if (!offering) {
      return undefined;
    }
    return props.resolve.call.offerings?.find(
      (item) =>
        item.offering_uuid === offering.uuid && item.state === 'accepted',
    );
  }, [props.resolve.call, props.resolve.offering]);

  // A call with templates accepts nothing else, so the offering is attached
  // through its template; with several to choose from, the applicant picks.
  const callTemplates = useMemo(
    () => props.resolve.call.resource_templates || [],
    [props.resolve.call],
  );
  const offeringTemplates = useMemo(
    () =>
      requestedOffering
        ? callTemplates.filter(
            (item) => item.requested_offering_uuid === requestedOffering.uuid,
          )
        : [],
    [callTemplates, requestedOffering],
  );

  // The name is carried into the project created on approval, so it is held to
  // the deployment's project-name pattern — same rule the backend applies in
  // ProposalSerializer.validate_name. That rule is the only description worth
  // showing: the placeholder already says to name the project, and the preview
  // below shows what the name becomes, so a sentence between them was only
  // something more to read.
  const nameDescription = getProjectNameRestrictionHint(config);
  const validateName = (value: string) =>
    required(value) || checkProjectNameRegex(value, config);

  useEffect(() => {
    // Delay focus to run after modal animation and autoFocus complete (~150ms)
    const timer = setTimeout(() => {
      const input =
        document.querySelector<HTMLInputElement>('input[name="name"]');
      input?.focus();
    }, 200);
    return () => clearTimeout(timer);
  }, []);

  const { mutate, isPending } = useManagedMutation({
    mutationFn: async (values: FormData) => {
      const response = await proposalProposalsCreate({
        body: {
          name: values.name,
          round_uuid: props.resolve.round.uuid,
        },
      });
      const offering = props.resolve.offering;
      if (offering) {
        const attachFailed = translate(
          'The offering could not be attached automatically. Please add it in the resource requests step.',
        );
        if (!requestedOffering) {
          // Don't hand back a proposal named after an offering it lacks.
          showError(attachFailed);
        } else if (callTemplates.length && offeringTemplates.length > 1) {
          showInfo(
            translate(
              'This call takes requests through its resource templates. Choose one in the resource requests step.',
            ),
          );
        } else if (callTemplates.length && !offeringTemplates.length) {
          showInfo(
            translate(
              "None of this call's resource templates is for {offering}. Choose one of its templates in the resource requests step.",
              { offering: offering.name },
            ),
          );
        } else {
          try {
            await proposalProposalsResourcesSet({
              path: { uuid: response.data.uuid },
              body: callTemplates.length
                ? { call_resource_template_uuid: offeringTemplates[0].uuid }
                : {
                    requested_offering_uuid: requestedOffering.uuid,
                    attributes: {},
                    // This dialog only names the proposal; the amounts and the
                    // purchase order are the resource-request step's job.
                    limits: {},
                    purchase_order_reference: '',
                  },
            });
          } catch (error) {
            // The backend names the actual constraint; the sentence alone does not.
            showErrorResponse(error, attachFailed);
          }
        }
      }
      return response;
    },
    onSuccess: (response) => onCreated(response.data.uuid),
    successMessage: callVocabulary
      ? translate('Proposal created successfully')
      : translate('Access request created successfully'),
    // The backend checks again what the applicant may do, and says what failed.
    errorMessage: callVocabulary
      ? translate('Unable to create the proposal.')
      : translate('Unable to create the access request.'),
  });

  return (
    // Deliberately no initial name: it becomes the project name on approval, so
    // defaulting it to the offering would have every applicant to a call
    // propose the same one — and name their project after the product rather
    // than their work.
    <Form<FormData>
      onSubmit={mutate}
      render={({ handleSubmit, invalid, submitting, values }) => {
        const projectName = getProposalProjectName(
          props.resolve.call,
          props.resolve.round,
          values.name,
        );
        return (
          <form onSubmit={handleSubmit}>
            <ModalDialog
              title={
                callVocabulary
                  ? translate('Create proposal')
                  : translate('Request access')
              }
              iconNode={<PlusCircleIcon weight="bold" />}
              iconColor="success"
              footer={
                <>
                  <CloseDialogButton variant="tertiary" />
                  <SubmitButton
                    disabled={invalid}
                    submitting={submitting || isPending}
                    // The dialog's title already says which of the two this
                    // is; the button just needs the verb every other create
                    // dialog in the app uses.
                    label={translate('Create')}
                    variant="primary"
                  />
                </>
              }
            >
              {notice}
              <PropertyList variant="summary" termWidth="md" space={1.5}>
                {/* The call and its round are the call's own names. Where the
                    deployment hides calls from applicants, a label other than
                    "Call" does not hide the name it introduces: the applicant
                    never meets that name again, so it says nothing to them. */}
                {callVocabulary ? (
                  <>
                    <CallNameRow name={props.resolve.call.name} />
                    <RoundReferenceRow name={props.resolve.round.name} />
                  </>
                ) : null}
                <RoundDeadlineRow
                  round={props.resolve.round}
                  callVocabulary={callVocabulary}
                  hasFixedDuration={Boolean(
                    props.resolve.call.fixed_duration_in_days,
                  )}
                />
              </PropertyList>
              <div className="mt-5.5">
                <StringGroup
                  label={getFieldLabel('name', labels)}
                  name="name"
                  placeholder={
                    labels?.name ? undefined : translate('Name your project')
                  }
                  maxLength={PROPOSAL_FIELD_MAX_LENGTH.name}
                  showCharacterCount
                  required
                  validate={validateName}
                  description={nameDescription}
                  spaceless
                  disabled={submitting || isPending}
                />
                {/* The call decides how the applicant's name becomes the
                    project's (its project name template), so show the result
                    rather than describing the rule in prose. */}
                {projectName ? (
                  <div className="text-quaternary text-xs mt-1.5">
                    {translate(
                      'Project name: {name}',
                      { name: <strong>{projectName}</strong> },
                      formatJsxTemplate,
                    )}
                  </div>
                ) : null}
              </div>
            </ModalDialog>
          </form>
        );
      }}
    />
  );
};
