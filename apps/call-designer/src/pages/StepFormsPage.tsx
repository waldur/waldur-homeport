import {
  CaretRightIcon,
  ClipboardTextIcon,
  CopySimpleIcon,
  GearSixIcon,
  LockSimpleIcon,
  PlusIcon,
  QuestionIcon,
  ShareNetworkIcon,
} from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import {
  earlierFormsOf,
  fieldPage,
  otherUses,
  SharedFormBadge,
} from 'waldur-proposals';
import {
  AlertItem,
  AppLink,
  Badge,
  BaseButton,
  buttonVariants,
  cn,
  NoResult,
  Tooltip,
} from 'waldur-ui';

import { ArchivedForm } from '../components/ArchivedForm';
import { FormEditor } from '../components/FormEditor';
import {
  NewStepFormDialog,
  useStartStepForm,
} from '../components/NewFormDialog';
import { SaveAsTemplateButton } from '../components/TemplateDialogs';
import { PreviewFormButton } from '../components/WholePreview';
import { CallStep, EditableCall, isArchived, useCallSteps } from '../queries';
import {
  appCrumb,
  leaveTo,
  stepFormHref,
  stepsHref,
  workflowStepsHref,
} from '../router';
import { useConfigureStep } from '../stepConfig';

type ButtonVariant = 'primary' | 'secondary' | 'tertiary';

interface StepProps {
  call: EditableCall;
  step: CallStep;
  /** Every step of the call, to tell what else uses the step's form. */
  steps: CallStep[];
}

/** Opens the New form dialog for the step. */
const NewStepFormButton = ({
  label,
  variant = 'tertiary',
  onStarted,
  ...props
}: StepProps & {
  label: string;
  variant?: ButtonVariant;
  onStarted?(): void;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <BaseButton
        variant={variant}
        size="lg"
        label={label}
        iconNode={<PlusIcon weight="bold" />}
        onClick={() => setOpen(true)}
      />
      <NewStepFormDialog
        {...props}
        open={open}
        onClose={() => setOpen(false)}
        onStarted={onStarted}
      />
    </>
  );
};

/**
 * Gives the step a copy of its own form: of a shared form, or of one other
 * places of the call use too, so that it changes for this step alone.
 */
const CopyStepFormButton = ({
  label,
  variant = 'primary',
  ...props
}: StepProps & { label: string; variant?: ButtonVariant }) => {
  const { call, step, steps } = props;
  const { start, isPending } = useStartStepForm(call, step, steps);
  return (
    <BaseButton
      variant={variant}
      size="lg"
      label={label}
      iconNode={<CopySimpleIcon weight="bold" />}
      pending={isPending}
      onClick={() =>
        start({ source: 'step', step: step.uuid, name: step.checklist_name })
      }
    />
  );
};

const ROW_CLASSES =
  'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-secondary bg-primary px-4 py-3';

const LINK_CLASSES =
  'inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand';

/**
 * Opens the step's settings where its form is chosen, on this page. None
 * for an archived call, whose steps are read-only.
 */
const ConfigureStepButton = ({
  call,
  step,
  variant = 'link',
}: {
  call: EditableCall;
  step: CallStep;
  /** A link-like button in a row of the list, a button elsewhere. */
  variant?: 'link' | 'button';
}) => {
  const configure = useConfigureStep(call);
  if (!configure) {
    return null;
  }
  const open = () =>
    void configure({ uuid: step.uuid }, fieldPage('checklist'), 'checklist');
  return variant === 'link' ? (
    <button type="button" className={LINK_CLASSES} onClick={open}>
      <GearSixIcon weight="bold" aria-hidden="true" />
      {translate('Configure step')}
    </button>
  ) : (
    <BaseButton
      variant="tertiary"
      size="lg"
      label={translate('Configure step')}
      iconNode={<GearSixIcon weight="bold" />}
      onClick={open}
    />
  );
};

const RequiredBadge = ({ step }: { step: CallStep }) =>
  step.checklist_required === false ? (
    <Badge variant="neutral" size="sm">
      {translate('Advisory')}
    </Badge>
  ) : (
    <Badge variant="warning" size="sm">
      {translate('Required to complete the step')}
    </Badge>
  );

const OffBadge = () => (
  <Badge variant="neutral" size="sm">
    {translate('Off')}
  </Badge>
);

/** Proposals have reached the step: its form can no longer be replaced. */
const LockedMark = () => {
  const label = translate(
    'Proposals have reached this step, so its form can no longer be replaced.',
  );
  return (
    <Tooltip label={label}>
      <span className="inline-flex text-tertiary">
        <LockSimpleIcon weight="bold" aria-hidden="true" />
        {/* The tooltip shows on hover only: screen readers get it here. */}
        <span className="sr-only">{label}</span>
      </span>
    </Tooltip>
  );
};

const StepRow = ({
  call,
  step,
  steps,
  position,
}: StepProps & {
  position: number;
}) => (
  <li className={cn(ROW_CLASSES, step.is_enabled === false && 'opacity-70')}>
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-tertiary"
      aria-hidden="true"
    >
      {position}
    </span>
    {/* The whole name and form part opens the step's page, form or not. */}
    <AppLink
      to={stepFormHref(call.uuid, step.uuid)}
      className="group min-w-0 flex-1 rounded-md no-underline hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <span className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 font-semibold group-hover:text-brand group-hover:underline">
          {step.name}
          <CaretRightIcon
            weight="bold"
            className="text-tertiary group-hover:text-brand"
            aria-hidden="true"
          />
        </span>
        {step.is_enabled === false && <OffBadge />}
      </span>
      {step.checklist ? (
        <span className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          {step.checklist_locked && <LockedMark />}
          <span className="text-secondary wrap-anywhere">
            {step.checklist_name}
          </span>
          {step.checklist_shared && <SharedFormBadge />}
          <RequiredBadge step={step} />
        </span>
      ) : (
        <span className="mt-1 flex items-center gap-2 text-sm text-tertiary">
          {step.checklist_locked && <LockedMark />}
          {translate('No form')}
        </span>
      )}
    </AppLink>
    {!step.checklist && !step.checklist_locked && !isArchived(call) && (
      <NewStepFormButton
        call={call}
        step={step}
        steps={steps}
        label={translate('Add a form')}
        onStarted={() => leaveTo(stepFormHref(call.uuid, step.uuid))}
      />
    )}
    <ConfigureStepButton call={call} step={step} />
  </li>
);

const StepList = ({ call }: { call: EditableCall }) => {
  const steps = useCallSteps(call.uuid);
  return (
    <Page>
      <PageHeader
        title={translate('Step forms')}
        description={
          isArchived(call)
            ? translate(
                'The forms evaluators and applicants filled in on the workflow steps of {call}, in the order the steps ran. The call is archived, so they can no longer be changed.',
                { call: call.name },
              )
            : translate(
                'The forms evaluators and applicants fill in on the workflow steps of {call}, in the order the steps run. Start a step’s own form here, or choose one in the step’s settings.',
                { call: call.name },
              )
        }
      />
      <QueryState
        query={steps}
        errorTitle={translate('Could not load the workflow steps')}
        isEmpty={!steps.data?.length}
        empty={
          <NoResult
            icon={<ClipboardTextIcon weight="bold" size={24} />}
            title={translate('This call has no workflow steps')}
            message={translate('Steps are added on the Steps page.')}
            actions={
              <AppLink
                to={workflowStepsHref(call.uuid)}
                className={buttonVariants({ variant: 'tertiary', size: 'lg' })}
              >
                {translate('Open Steps')}
              </AppLink>
            }
          />
        }
      >
        {() => (
          <ol
            className="flex flex-col gap-2"
            aria-label={translate('Workflow steps')}
          >
            {steps.data.map((step, index) => (
              <StepRow
                key={step.uuid}
                call={call}
                step={step}
                steps={steps.data}
                position={index + 1}
              />
            ))}
          </ol>
        )}
      </QueryState>
    </Page>
  );
};

const SharedWithinCall = ({ uses }: { uses: string[] }) => (
  <AlertItem
    type="floating"
    variant="warning"
    className="mb-4"
    title={translate('This form is used in more places of the call')}
    body={translate('A change here also changes it for: {uses}.', {
      uses: uses.join(', '),
    })}
  />
);

const LockedStepForm = () => (
  <AlertItem
    type="floating"
    variant="info"
    className="mb-4"
    title={translate('Proposals have reached this step')}
    body={translate(
      'Its form holds their answers, so it can no longer be replaced.',
    )}
  />
);

/** Replacing the step's form, or making it the step's own, until proposals reach the step. */
const StepFormActions = ({
  uses,
  ...props
}: StepProps & { uses: string[] }) => {
  const { step } = props;
  if (step.checklist_locked) {
    return null;
  }
  return (
    <>
      {step.checklist_shared ? (
        <CopyStepFormButton
          {...props}
          variant="secondary"
          label={translate('Make a copy')}
        />
      ) : uses.length ? (
        <CopyStepFormButton
          {...props}
          variant="secondary"
          label={translate('Make a copy for this step')}
        />
      ) : null}
      <NewStepFormButton {...props} label={translate('Replace form')} />
    </>
  );
};

/** A form the user cannot change here, such as one other calls use too. */
const SharedStepForm = (props: StepProps) => {
  const { call, step } = props;
  const canChange = !step.checklist_locked;
  return (
    <NoResult
      icon={<ShareNetworkIcon weight="bold" size={24} />}
      title={translate('This form is shared')}
      message={
        canChange
          ? translate(
              '{form} is also used by other calls or by the whole portal, so a change to it would change their steps too. Only staff can change it. Make a copy of your own to edit it here; the others keep the original.',
              { form: step.checklist_name },
            )
          : translate(
              '{form} is also used by other calls or by the whole portal, so a change to it would change their steps too. Only staff can change it. Proposals have reached this step, so it can no longer switch to a copy of its own.',
              { form: step.checklist_name },
            )
      }
      actions={
        <div className="flex flex-wrap justify-center gap-3">
          {canChange && (
            <>
              <CopyStepFormButton {...props} label={translate('Make a copy')} />
              <NewStepFormButton
                {...props}
                label={translate('Start another form')}
              />
            </>
          )}
          <PreviewFormButton callUuid={call.uuid} formUuid={step.checklist} />
          <ConfigureStepButton call={call} step={step} variant="button" />
        </div>
      }
    />
  );
};

/** A step without a form: start one, unless proposals have reached the step. */
const NoStepForm = (props: StepProps) => {
  const { call, step } = props;
  return (
    <NoResult
      icon={<ClipboardTextIcon weight="bold" size={24} />}
      title={translate('This step has no form')}
      message={
        isArchived(call)
          ? translate(
              'The step is completed without a form. The call is archived, so it can no longer get one.',
            )
          : step.checklist_locked
            ? translate(
                'The step is completed without a form. Proposals have reached it, so it can no longer get one.',
              )
            : translate(
                'The step is completed without a form. Start one of the call’s own from a template, another step or blank, or choose one in the step’s settings.',
              )
      }
      actions={
        <div className="flex flex-wrap justify-center gap-3">
          {!step.checklist_locked && !isArchived(call) && (
            <NewStepFormButton
              {...props}
              variant="primary"
              label={translate('Add a form')}
            />
          )}
          <ConfigureStepButton call={call} step={step} variant="button" />
        </div>
      }
    />
  );
};

const StepForm = ({
  call,
  stepUuid,
  questionUuid,
}: {
  call: EditableCall;
  stepUuid: string;
  questionUuid?: string;
}) => {
  const steps = useCallSteps(call.uuid);
  const step = steps.data?.find((item) => item.uuid === stepUuid);
  const uses = useMemo(
    () => (step?.checklist ? otherUses(call, step, steps.data) : []),
    [call, step, steps.data],
  );
  const earlierForms = useMemo(
    () =>
      step?.checklist
        ? earlierFormsOf(step.checklist, steps.data, call.compliance_checklist)
        : [],
    [step, steps.data, call.compliance_checklist],
  );
  const listCrumb = {
    key: 'steps',
    text: translate('Step forms'),
    to: stepsHref(call.uuid),
  };
  return (
    <QueryState
      query={steps}
      placement="fill"
      errorTitle={translate('Could not load the workflow steps')}
      isEmpty={!step}
      empty={
        <Page>
          <PageHeader title={translate('Step forms')} />
          <NoResult
            icon={<QuestionIcon weight="bold" size={24} />}
            title={translate('This step is not in the call')}
            message={translate(
              'It may have been removed from the call’s workflow. Choose a step from the list.',
            )}
            actions={
              <AppLink
                to={stepsHref(call.uuid)}
                className={buttonVariants({ variant: 'tertiary', size: 'lg' })}
              >
                {translate('All step forms')}
              </AppLink>
            }
          />
        </Page>
      }
    >
      {() => (
        <Page>
          <PageHeader
            title={step.name}
            badge={step.is_enabled === false ? <OffBadge /> : undefined}
            breadcrumbs={[
              appCrumb(call.uuid),
              listCrumb,
              { key: 'step', text: step.name, active: true },
            ]}
            description={
              step.checklist
                ? step.checklist_required === false
                  ? translate(
                      'The form filled in on this step. It is advisory: the step can be completed without answering it.',
                    )
                  : translate(
                      'The form filled in on this step. Its required questions must be answered before the step can be completed.',
                    )
                : undefined
            }
            actions={<ConfigureStepButton call={call} step={step} />}
          />
          {step.checklist ? (
            <FormEditor
              key={step.checklist}
              callUuid={call.uuid}
              formUuid={step.checklist}
              questionUuid={questionUuid}
              earlierForms={earlierForms}
              editable={!isArchived(call)}
              readOnly={
                isArchived(call) ? (
                  <ArchivedForm
                    callUuid={call.uuid}
                    formUuid={step.checklist}
                  />
                ) : (
                  <SharedStepForm call={call} step={step} steps={steps.data} />
                )
              }
              notice={
                uses.length || step.checklist_locked ? (
                  <>
                    {step.checklist_locked && <LockedStepForm />}
                    {uses.length ? <SharedWithinCall uses={uses} /> : null}
                  </>
                ) : null
              }
              actions={
                <>
                  <SaveAsTemplateButton
                    call={call}
                    type="workflow_step"
                    formUuid={step.checklist}
                    formName={step.checklist_name}
                  />
                  <StepFormActions
                    call={call}
                    step={step}
                    steps={steps.data}
                    uses={uses}
                  />
                </>
              }
            />
          ) : (
            <NoStepForm call={call} step={step} steps={steps.data} />
          )}
        </Page>
      )}
    </QueryState>
  );
};

/** A call's workflow steps and their forms, or one step's form. */
export const StepFormsPage = ({
  call,
  stepUuid,
  questionUuid,
}: {
  call: EditableCall;
  stepUuid?: string;
  /** The question of the step's form to open it on. */
  questionUuid?: string;
}) =>
  stepUuid ? (
    <StepForm call={call} stepUuid={stepUuid} questionUuid={questionUuid} />
  ) : (
    <StepList call={call} />
  );
