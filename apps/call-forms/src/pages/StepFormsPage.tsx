import {
  ArrowSquareOutIcon,
  ClipboardTextIcon,
  LockIcon,
  QuestionIcon,
} from '@phosphor-icons/react';
import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import {
  AlertItem,
  AppLink,
  Badge,
  buttonVariants,
  cn,
  NoResult,
} from 'waldur-ui';

import { FormEditor } from '../components/FormEditor';
import { callStepsSettingsUrl } from '../links';
import { CallStep, EditableCall, useCallSteps } from '../queries';
import { stepFormHref, stepsHref } from '../router';

const ROW_CLASSES =
  'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-secondary bg-primary px-4 py-3';

const LINK_CLASSES =
  'inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand';

/** Opens the call's Steps & settings in the portal, where a form is chosen. */
const StepsSettingsLink = ({
  call,
  label = translate('Steps & settings'),
}: {
  call: EditableCall;
  label?: string;
}) => (
  <AppLink to={callStepsSettingsUrl(call.uuid)} className={LINK_CLASSES}>
    {label}
    <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
  </AppLink>
);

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

const StepRow = ({
  call,
  step,
  position,
}: {
  call: EditableCall;
  step: CallStep;
  position: number;
}) => (
  <li className={cn(ROW_CLASSES, step.is_enabled === false && 'opacity-70')}>
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-tertiary"
      aria-hidden="true"
    >
      {position}
    </span>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{step.name}</span>
        {step.is_enabled === false && <OffBadge />}
      </div>
      {step.checklist ? (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          <AppLink
            to={stepFormHref(call.uuid, step.uuid)}
            className="font-semibold text-brand wrap-anywhere"
          >
            {step.checklist_name}
          </AppLink>
          <RequiredBadge step={step} />
        </div>
      ) : (
        <p className="mt-1 text-sm text-tertiary">{translate('No form')}</p>
      )}
    </div>
    <StepsSettingsLink call={call} />
  </li>
);

const StepList = ({ call }: { call: EditableCall }) => {
  const steps = useCallSteps(call.uuid);
  return (
    <Page>
      <PageHeader
        title={translate('Step forms')}
        description={translate(
          'The forms evaluators and applicants fill in on the workflow steps of {call}, in the order the steps run. A step’s form is chosen in the call’s Steps & settings.',
          { call: call.name },
        )}
      />
      <QueryState
        query={steps}
        errorTitle={translate('Could not load the workflow steps')}
        isEmpty={!steps.data?.length}
        empty={
          <NoResult
            icon={<ClipboardTextIcon weight="bold" size={24} />}
            title={translate('This call has no workflow steps')}
            message={translate(
              'Steps are added in the call’s Steps & settings.',
            )}
            noAction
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
                position={index + 1}
              />
            ))}
          </ol>
        )}
      </QueryState>
    </Page>
  );
};

/** The other places of the call that use the same form. */
const otherUses = (
  call: EditableCall,
  step: CallStep,
  steps: CallStep[],
): string[] => [
  ...(call.compliance_checklist === step.checklist
    ? [translate('the application form')]
    : []),
  ...steps
    .filter(
      (other) => other.uuid !== step.uuid && other.checklist === step.checklist,
    )
    .map((other) => other.name),
];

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

/** A form the user cannot change here, such as one other calls use too. */
const SharedStepForm = ({
  call,
  step,
}: {
  call: EditableCall;
  step: CallStep;
}) => (
  <NoResult
    icon={<LockIcon weight="bold" size={24} />}
    title={translate('This form is shared')}
    message={translate(
      '{form} is also used by other calls or by the whole portal, so a change to it would change their steps too. Only staff can change it.',
      { form: step.checklist_name },
    )}
    actions={
      <AppLink
        to={callStepsSettingsUrl(call.uuid)}
        className={buttonVariants({ variant: 'tertiary', size: 'lg' })}
      >
        {translate('Open Steps & settings')}
      </AppLink>
    }
  />
);

const StepForm = ({
  call,
  stepUuid,
}: {
  call: EditableCall;
  stepUuid: string;
}) => {
  const steps = useCallSteps(call.uuid);
  const step = steps.data?.find((item) => item.uuid === stepUuid);
  const uses = useMemo(
    () => (step?.checklist ? otherUses(call, step, steps.data) : []),
    [call, step, steps.data],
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
            actions={<StepsSettingsLink call={call} />}
          />
          {step.checklist ? (
            <FormEditor
              key={step.checklist}
              callUuid={call.uuid}
              formUuid={step.checklist}
              readOnly={<SharedStepForm call={call} step={step} />}
              notice={uses.length ? <SharedWithinCall uses={uses} /> : null}
            />
          ) : (
            <NoResult
              icon={<ClipboardTextIcon weight="bold" size={24} />}
              title={translate('This step has no form')}
              message={translate(
                'The step is completed without a form. You can choose one in the call’s Steps & settings.',
              )}
              actions={
                <AppLink
                  to={callStepsSettingsUrl(call.uuid)}
                  className={buttonVariants({
                    variant: 'tertiary',
                    size: 'lg',
                  })}
                >
                  {translate('Open Steps & settings')}
                </AppLink>
              }
            />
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
}: {
  call: EditableCall;
  stepUuid?: string;
}) =>
  stepUuid ? (
    <StepForm call={call} stepUuid={stepUuid} />
  ) : (
    <StepList call={call} />
  );
