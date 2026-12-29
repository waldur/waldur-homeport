import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FORM_ERROR } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { FC, useCallback, useMemo, useRef, useState } from 'react';
import { getErrorBody } from 'waldur-auth-core';
import { translate } from 'waldur-i18n-runtime';
import {
  Proposal,
  ProviderOfferingDetails as Offering,
  RequestedOffering,
  RequestedResource,
} from 'waldur-js-client';
import { Limits } from 'waldur-marketplace';
import { useNotify } from 'waldur-notifications';
import { EditorLoading } from 'waldur-projects';
import { LoadingErred, ProgressStep, useModal } from 'waldur-ui';
import { WizardFormContainer } from 'waldur-wizard';

import { complianceErrorsByField } from '../draft/formAnswers';
import { checklistInitialValues } from '../stepForm/StepChecklistForm';

import { getPurchaseOrderRequirement } from './purchaseOrderRequirement';
import { RequestAmountsPage } from './RequestAmountsPage';
import {
  asksRequestQuestions,
  fetchOfferingRequestForm,
  fetchRequestChecklist,
  invalidateRequestAnswers,
  offeringRequestFormKey,
  requestAnswersToSend,
  requestChecklistKey,
} from './requestAnswers';
import { RequestOfferingPage } from './RequestOfferingPage';
import { RequestOptionsPage } from './RequestOptionsPage';
import { RequestQuestionsPage } from './RequestQuestionsPage';
import { saveResourceRequest } from './saveResourceRequest';

interface RequestFormData {
  offering: RequestedOffering;
  attributes: Record<string, any>;
  limits?: Limits;
  purchase_order_reference?: string;
  /** Newly picked document; null means keep whatever is already stored. */
  attachment?: File | null;
}

export interface ResourceRequestFormDialogProps {
  resolve: {
    proposal: Proposal;
    resourceRequest?: RequestedResource;
    refetch(): void;
  };
}

const ARRAY_MUTATORS = { ...arrayMutators };

const WizardForms = [
  RequestOfferingPage,
  RequestAmountsPage,
  RequestOptionsPage,
];

const steps: ProgressStep[] = [
  { key: 'offering', label: translate('Select offering'), completed: false },
  { key: 'configure', label: translate('Configure request'), completed: false },
  {
    key: 'additional',
    label: translate('Additional configuration'),
    completed: false,
  },
];

const detailsStep: ProgressStep = {
  key: 'details',
  label: translate('Details'),
  completed: false,
};

/** Adds a resource request to a proposal, or edits one. */
export const ResourceRequestFormDialog: FC<ResourceRequestFormDialogProps> = (
  props,
) => {
  const { showErrorResponse, showSuccess } = useNotify();
  const { closeDialog } = useModal();
  const queryClient = useQueryClient();
  const { proposal, refetch } = props.resolve;
  const editedRequest = props.resolve.resourceRequest;
  // A request this dialog created whose answers were refused: the next
  // attempt edits it rather than creating another.
  const [createdRequest, setCreatedRequest] = useState<{ uuid?: string }>();
  const savedRequestUuid = editedRequest?.uuid ?? createdRequest?.uuid;
  const isEdit = Boolean(savedRequestUuid);

  const [mainOffering, setMainOffering] = useState<Offering>(null);
  // Seeded with the saved offering, so the Details page is counted from the
  // first render on.
  const [requestedOffering, setRequestedOffering] = useState<any>(
    editedRequest?.requested_offering ?? null,
  );
  const asksQuestions = asksRequestQuestions({
    requested_offering: requestedOffering,
  });
  // The request being edited, still on its offering: its own questions, with
  // the answers it saved. Any other choice: the offering's form, unanswered.
  const readsSavedAnswers =
    Boolean(editedRequest) &&
    asksQuestions &&
    requestedOffering?.uuid === editedRequest.requested_offering.uuid;

  const savedChecklist = useQuery({
    queryKey: requestChecklistKey(proposal.uuid, editedRequest?.uuid),
    queryFn: () => fetchRequestChecklist(proposal.uuid, editedRequest.uuid),
    enabled: Boolean(editedRequest) && asksRequestQuestions(editedRequest),
    refetchOnWindowFocus: false,
    // Read once for the dialog: its answers are the form's first values.
    staleTime: Infinity,
  });
  const offeringForm = useQuery({
    queryKey: offeringRequestFormKey(
      proposal.call_uuid,
      requestedOffering?.uuid,
    ),
    queryFn: () =>
      fetchOfferingRequestForm(proposal.call_uuid, requestedOffering.uuid),
    enabled: asksQuestions && !readsSavedAnswers,
    refetchOnWindowFocus: false,
  });
  const requestChecklist = readsSavedAnswers
    ? savedChecklist.data
    : asksQuestions
      ? offeringForm.data
      : undefined;
  const checklistState = readsSavedAnswers ? savedChecklist : offeringForm;

  // The form's first values, kept once read (see below).
  const initialValuesRef = useRef<Record<string, unknown>>(undefined);

  const callback = useCallback(
    async (formData: RequestFormData) => {
      const attributes = {};
      if (formData.attributes) {
        Object.assign(attributes, formData.attributes);
      }
      // Limits belong in the model's own `limits` field. They used to be
      // written into `attributes.limits`, which round-tripped through this
      // dialog but left RequestedResource.limits empty — so the requested
      // amount never reached allocate_proposal, and approved proposals
      // provisioned resources with no quota at all.
      const payload = {
        requested_offering_uuid: formData.offering.uuid,
        attributes,
        limits: formData.limits || {},
        purchase_order_reference: formData.purchase_order_reference || '',
      };
      const answers = asksQuestions
        ? requestAnswersToSend(
            formData as unknown as Record<string, unknown>,
            requestChecklist?.questions as any,
            readsSavedAnswers ? initialValuesRef.current : undefined,
          )
        : [];
      let result;
      try {
        result = await saveResourceRequest({
          proposalUuid: proposal.uuid,
          requestUuid: savedRequestUuid,
          payload,
          attachment: formData.attachment,
          answers,
        });
      } catch (error) {
        showErrorResponse(error, translate('Something went wrong'));
        return undefined;
      }
      // The step's tick and the submit verdict follow the answers too.
      invalidateRequestAnswers(queryClient, proposal.uuid);
      refetch();
      if (result.status === 'answers-refused') {
        // The request is saved: the dialog stays on the refused answers,
        // and saves that request again rather than creating another.
        if (!editedRequest) setCreatedRequest(result.request);
        showErrorResponse(
          result.error,
          translate('The request is saved, but its answers were not.'),
        );
        return (
          complianceErrorsByField(getErrorBody(result.error), answers) ?? {
            [FORM_ERROR]: translate('Unable to save the answers.'),
          }
        );
      }
      showSuccess(
        isEdit
          ? translate('Resource request has been updated.')
          : translate('Resource request has been submitted.'),
      );
      closeDialog();
      return undefined;
    },
    [
      proposal.uuid,
      savedRequestUuid,
      editedRequest,
      asksQuestions,
      requestChecklist,
      readsSavedAnswers,
      isEdit,
      queryClient,
      refetch,
      showSuccess,
      showErrorResponse,
      closeDialog,
    ],
  );

  // Built once. Inline, this object — and the fresh `offering` copy inside it —
  // got a new identity on every render, so react-final-form saw new
  // initialValues and reinitialised the form. Since a value change re-renders
  // this dialog through the FormSpy below, every keystroke was wiped: the
  // purchase order reference refused to accept input and a chosen file
  // disappeared the moment it was picked. The saved answers are read before
  // the form is drawn, so they are part of the first values, not a reset.
  if (
    !initialValuesRef.current &&
    (!editedRequest ||
      !asksRequestQuestions(editedRequest) ||
      savedChecklist.isSuccess)
  ) {
    initialValuesRef.current = editedRequest
      ? {
          offering: { ...editedRequest.requested_offering },
          attributes: editedRequest.attributes,
          // Fall back to the legacy location for requests written before
          // limits moved to their own field.
          limits: editedRequest.limits || editedRequest.attributes?.limits,
          plan: editedRequest.requested_offering.plan_details,
          purchase_order_reference:
            editedRequest.purchase_order_reference || '',
          // The stored document is a URL, not a File; leaving the picker
          // empty means "keep what is there" rather than re-uploading it.
          attachment: null,
          ...checklistInitialValues(savedChecklist.data?.questions ?? []),
        }
      : {};
  }

  const handleFormChange = useCallback(
    (values) => {
      if (values?.mainOffering !== mainOffering) {
        setMainOffering(values?.mainOffering);
      }
      if (values?.offering !== requestedOffering) {
        setRequestedOffering(values?.offering);
      }
    },
    [mainOffering, requestedOffering],
  );

  const WizardStepsData = useMemo(() => {
    // The last step carries the purchase order as well as the offering
    // options, so it has to survive for an offering that needs one but
    // declares no options — otherwise the field the call demands is
    // unreachable and the proposal can never be submitted.
    const { showPurchaseOrder } = getPurchaseOrderRequirement(
      requestedOffering,
      mainOffering,
    );
    const base =
      mainOffering?.options?.order?.length || showPurchaseOrder
        ? { steps, wizardForms: WizardForms }
        : {
            steps: steps.slice(0, 2),
            wizardForms: WizardForms.slice(0, 2),
          };
    // The questions the offering asks of each request, last.
    return asksQuestions
      ? {
          steps: [...base.steps, detailsStep],
          wizardForms: [...base.wizardForms, RequestQuestionsPage],
        }
      : base;
  }, [mainOffering, requestedOffering, asksQuestions]);

  if (!initialValuesRef.current) {
    return savedChecklist.error ? (
      <LoadingErred
        message={translate('Unable to load the questions of the request.')}
        loadData={savedChecklist.refetch}
      />
    ) : (
      <EditorLoading />
    );
  }

  return (
    <WizardFormContainer
      form="ProposalResourceForm"
      title={
        isEdit ? translate('Edit resource request') : translate('New resource')
      }
      submitLabel={isEdit ? translate('Save') : translate('Create')}
      onSubmit={callback}
      steps={WizardStepsData.steps}
      wizardForms={WizardStepsData.wizardForms}
      initialValues={initialValuesRef.current}
      // A repeating group's rows are a FieldArray.
      mutators={ARRAY_MUTATORS}
      // One height for every step and both cost tabs, sized to the tallest: the
      // dialog used to grow and shrink as the applicant moved through it, which
      // slid the footer buttons out from under the cursor. pb-0 because the
      // footer supplies the gap below.
      modalProps={{ bodyClassName: 'min-h-[550px] pb-0' }}
      data={{
        call: {
          uuid: proposal.call_uuid,
          name: proposal.call_name,
        },
        // Narrows the picker to what the proposal's round may request.
        roundUuid: proposal.round?.uuid,
        // The picker cannot hold the stored document — it is a URL, not a File
        // — so hand it to the purchase order block separately, or an editor
        // sees an empty field where their attachment should be. Moving the
        // request to another offering drops the document.
        existingAttachment:
          requestedOffering?.uuid === editedRequest?.requested_offering.uuid
            ? editedRequest?.attachment
            : undefined,
        // For the first page's "already requested" notice; the request being
        // edited is not counted against itself.
        proposalUuid: proposal.uuid,
        editingRequestUuid: savedRequestUuid,
        requestChecklist,
        loadingChecklist: checklistState.isLoading,
        checklistError: checklistState.error,
        reloadChecklist: checklistState.refetch,
      }}
      onChange={handleFormChange}
    />
  );
};
