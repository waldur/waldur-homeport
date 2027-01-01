import { ArrowCounterClockwiseIcon, EyeIcon } from '@phosphor-icons/react';
import arrayMutators from 'final-form-arrays';
import { ComponentProps, ReactNode, useMemo, useState } from 'react';
import { Form } from 'react-final-form';
import { translate } from 'waldur-i18n-runtime';
import { QueryState } from 'waldur-layout';
import {
  ChecklistQuestions,
  ComplianceCardView,
  ComplianceFormCard,
  getComplianceCards,
  getComplianceParts,
  getMissingComplianceAnswers,
} from 'waldur-proposals';
import { BaseButton, ModalDialog, ModalShell, StepCard } from 'waldur-ui';

import { buildPreviewQuestions, PreviewQuestion } from '../preview';
import {
  ApplicationParts,
  EditableForm,
  useApplicationParts,
  useFormAccess,
  useFormConditions,
  useFormQuestions,
} from '../queries';

import {
  ProjectDetailsPreview,
  ProjectTeamCard,
  ResourceRequestsCard,
} from './ApplicationParts';

const noSubmit = () => undefined;

/** The questions' and their conditions' loading as one: without its conditions
 * the form would show questions it hides. */
export const formLoading = (
  questions: ReturnType<typeof useFormQuestions>,
  conditions: ReturnType<typeof useFormConditions>,
) => ({
  isLoading: questions.isLoading || conditions.isLoading,
  isError: questions.isError || conditions.isLoadingError,
  refetch: () => Promise.all([questions.refetch(), conditions.refetch()]),
});

interface FormCardsProps {
  questions: PreviewQuestion[];
  formName: string;
  values: Record<string, unknown>;
  errors: Record<string, unknown>;
}

/** The form's cards, as the applicant's page draws them, all open. */
const FormCards = ({ questions, formName, values, errors }: FormCardsProps) => {
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const fold = (id: string) => ({
    isOpen: !folded[id],
    onToggle: (isOpen: boolean) =>
      setFolded((current) => ({ ...current, [id]: !isOpen })),
  });
  const parts = useMemo(() => getComplianceParts(questions), [questions]);

  if (!questions.length) {
    return (
      <StepCard title={translate('Application form')}>
        <p className="text-tertiary">
          {translate(
            'The form has no questions yet, so applicants do not see this part.',
          )}
        </p>
      </StepCard>
    );
  }
  if (!parts) {
    // Required always or for some answers: complete once nothing the
    // answers given ask for is missing.
    const required = questions.some(
      (question) => question.required || question.required_when_question,
    );
    return (
      <ComplianceFormCard
        questions={questions}
        values={values}
        answerErrors={errors}
        isRequired={required}
        isCompleted={
          required &&
          !getMissingComplianceAnswers(questions, values, errors).length
        }
        {...fold('form')}
      />
    );
  }
  return (
    <>
      {getComplianceCards(parts, questions, values, formName, errors).map(
        (card) => (
          <ComplianceCardView
            key={card.id}
            card={card}
            values={values}
            answerErrors={errors}
            isRequired={card.required}
            isCompleted={card.completed}
            {...fold(card.id)}
          />
        ),
      )}
    </>
  );
};

/** The application's other parts, read before the form is drawn: a reset
 * then starts the answers over without reading them again. */
const WithApplicationParts = ({
  callUuid,
  children,
}: {
  callUuid: string;
  children(parts: ApplicationParts): ReactNode;
}) => {
  const parts = useApplicationParts(callUuid);
  return (
    <QueryState
      query={parts}
      errorTitle={translate('Could not load the call’s settings')}
    >
      {() => <>{children(parts.data)}</>}
    </QueryState>
  );
};

/** What opens the preview, and its title. */
export const wholePreviewLabel = (application: boolean) =>
  application
    ? translate('Preview the whole application')
    : translate('Preview the whole form');

interface WholePreviewProps {
  /** The call whose form it is; none for a template. */
  callUuid?: string;
  formName: string;
  /** The call's application form, shown among the application's other parts;
   * a step's form, or a template, is shown alone. Needs the call. */
  application: boolean;
  questions: PreviewQuestion[];
  /** The questions' and conditions' loading (see formLoading). */
  loading: ComponentProps<typeof QueryState>['query'];
  onClose(): void;
}

/**
 * The whole form to try out, as whoever fills it in sees it: an answer shows
 * and hides questions anywhere in it. Nothing is sent or saved; the answers
 * go when it closes.
 */
export const WholePreview = ({
  callUuid,
  formName,
  application,
  questions,
  loading,
  onClose,
}: WholePreviewProps) => {
  // A new form for each reset: no answers, none touched.
  const [resets, setResets] = useState(0);
  // The parts every application has are drawn with the form, for a reset to
  // clear them too.
  const renderForm = (parts?: ApplicationParts) => (
    <Form
      key={resets}
      onSubmit={noSubmit}
      mutators={{ ...arrayMutators }}
      subscription={{ values: true, errors: true }}
      render={({ values, errors }) => (
        <div className="flex flex-col gap-4" data-testid="whole-preview">
          {parts ? (
            <>
              <ProjectDetailsPreview
                parts={parts}
                values={values}
                errors={errors}
              />
              <FormCards
                questions={questions}
                formName={formName}
                values={values}
                errors={errors}
              />
              <ResourceRequestsCard parts={parts} />
              <ProjectTeamCard parts={parts} />
            </>
          ) : (
            <StepCard title={formName}>
              <ChecklistQuestions
                questions={questions}
                values={values}
                canEdit
              />
            </StepCard>
          )}
        </div>
      )}
    />
  );
  return (
    <ModalShell open onHide={onClose} size="xl" backdrop="static">
      <ModalDialog
        title={wholePreviewLabel(application)}
        subtitle={
          application
            ? translate(
                'As applicants see it. Try answers to see what they show; nothing is saved.',
              )
            : translate(
                'As those who fill it in see it. Try answers to see what they show; nothing is saved.',
              )
        }
        actions={
          <BaseButton
            variant="text-primary"
            size="sm"
            label={translate('Reset')}
            iconNode={<ArrowCounterClockwiseIcon weight="bold" />}
            onClick={() => setResets((count) => count + 1)}
          />
        }
        bodyClassName="bg-secondary pt-[24px]"
      >
        <QueryState
          query={loading}
          errorTitle={translate('Could not load the form')}
        >
          {() =>
            application && callUuid ? (
              <WithApplicationParts callUuid={callUuid}>
                {renderForm}
              </WithApplicationParts>
            ) : (
              renderForm()
            )
          }
        </QueryState>
      </ModalDialog>
    </ModalShell>
  );
};

interface PreviewFormButtonProps {
  /** The call whose form it is; none for a template. */
  callUuid?: string;
  formUuid: string;
  /** The call's application form, not a step's. */
  application?: boolean;
}

const LoadedPreview = ({
  form,
  ...props
}: Omit<WholePreviewProps, 'formName' | 'questions' | 'loading'> & {
  form: EditableForm;
}) => {
  const questions = useFormQuestions(form.uuid, true);
  const urls = useMemo(
    () => questions.data?.map((question) => question.url),
    [questions.data],
  );
  const conditions = useFormConditions(form.uuid, urls);
  const previewQuestions = useMemo(
    () => buildPreviewQuestions(questions.data ?? [], conditions.data ?? []),
    [questions.data, conditions.data],
  );
  return (
    <WholePreview
      {...props}
      formName={form.name}
      questions={previewQuestions}
      loading={formLoading(questions, conditions)}
    />
  );
};

/** Previews a form the user cannot edit here, if they may read it. */
export const PreviewFormButton = ({
  callUuid,
  formUuid,
  application = false,
}: PreviewFormButtonProps) => {
  const [open, setOpen] = useState(false);
  const form = useFormAccess(formUuid).data?.form;
  if (!form) {
    return null;
  }
  return (
    <>
      <BaseButton
        variant="tertiary"
        size="lg"
        label={wholePreviewLabel(application)}
        iconNode={<EyeIcon weight="bold" />}
        onClick={() => setOpen(true)}
      />
      {open && (
        <LoadedPreview
          callUuid={callUuid}
          form={form}
          application={application}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
};
