import { ArrowClockwiseIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useEffect } from 'react';
import { Field } from 'react-final-form';
import { FieldError, FormGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { projectsChecklistTemplateRetrieve } from 'waldur-js-client';
import { BaseButton, LoadingSpinner, NoResult } from 'waldur-ui';
import { WizardModal, WizardStepProps } from 'waldur-wizard';

import { useProjectCreateOptions } from './config';
import { QuestionAnswerField } from './questions/QuestionAnswerField';

/** A question's error, once the field is touched. */
const QuestionError = ({ name }: { name: string }) => (
  <Field
    name={name}
    component={({ meta }) =>
      meta.touched && (meta.error || meta.submitError) ? (
        <FieldError error={meta.error || meta.submitError} />
      ) : null
    }
  />
);

/** The organisation's project metadata checklist, one field per question. */
export const Step2Metadata: FC<WizardStepProps> = (props) => {
  const { renderQuestion } = useProjectCreateOptions();
  const customerUuid = props.values.customer?.uuid;
  const {
    data: checklistData,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['ProjectsChecklistTemplate', customerUuid],
    queryFn: () =>
      customerUuid
        ? projectsChecklistTemplateRetrieve({
            query: { parent_uuid: customerUuid },
          }).then((res) => res.data)
        : null,
    staleTime: 3 * 60_000,
  });

  const questions = checklistData?.questions || [];

  // Kept in the form data, for the submit to pair answers with questions.
  useEffect(() => {
    if (questions?.length) {
      props.form.change('questions', questions);
    }
  }, [questions]);

  return (
    <WizardModal {...props} submitDisabled={Boolean(error) || isLoading}>
      {isLoading ? (
        <LoadingSpinner />
      ) : error ? (
        <NoResult
          icon={<WarningCircleIcon weight="bold" size={24} />}
          title={translate('Unable to load questions.')}
          message={translate('Check your connection and try again.')}
          actions={
            <BaseButton
              variant="tertiary"
              size="lg"
              iconNode={<ArrowClockwiseIcon weight="bold" />}
              label={translate('Reload')}
              onClick={() => refetch()}
            />
          }
        />
      ) : questions?.length ? (
        questions.map((question) => (
          <FormGroup
            key={question.uuid}
            label={question.description}
            required={question.required}
          >
            {renderQuestion ? (
              renderQuestion(question as any, `metadata.${question.uuid}`)
            ) : (
              <QuestionAnswerField
                question={question as any}
                name={`metadata.${question.uuid}`}
              />
            )}
            <QuestionError name={`metadata.${question.uuid}`} />
          </FormGroup>
        ))
      ) : (
        <p className="text-center">{translate('There is no checklist.')}</p>
      )}
    </WizardModal>
  );
};
