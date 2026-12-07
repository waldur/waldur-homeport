import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Field } from 'react-final-form';
import { proposalProposalsChecklistRetrieve } from 'waldur-js-client';

import { AccordionCard, FormText } from 'waldur-ui';
import { StepComponentProps } from 'waldur-wizard';

import { SHORT_STALE_TIME } from '@/core/constants';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { StringField, TextField, NumberField, SelectField } from '@/form';
import { FormGroup } from '@/form';
import { DateField } from '@/form/DateField';
import { translate } from '@/i18n';
import { ChecklistFileUpload } from '@/marketplace-checklist/ChecklistFileUpload';
import { CHECKLIST_NO_CONFIGURED_MSG } from '@/marketplace-checklist/constants';
import { getVisibleQuestions } from '@/marketplace-checklist/questionDependencies';
import { RepeatingGroupField } from '@/marketplace-checklist/RepeatingGroupField';
import { usesCallVocabulary } from '@/proposals/presentation';
import { useNotify } from '@/store/notify';

import { isComplianceQuestionAnswered } from './complianceUtils';
import { QuestionDependencyHint } from './QuestionDependencyHint';
import { StepHeaderContent } from './StepHeaderContent';

// Simple field component mapping for React Final Form
const getFieldComponent = (questionType: string) => {
  switch (questionType) {
    case 'text_input':
      return StringField;
    case 'text_area':
    case 'rich_text':
      return TextField;
    case 'boolean':
      return SelectField; // Use dropdown for clear Yes/No/Unanswered states
    case 'number':
      return NumberField;
    case 'date':
      return DateField;
    case 'single_select':
      return SelectField;
    case 'multi_select':
      return SelectField;
    case 'file':
    case 'multiple_files':
      return null; // Handled separately with custom render
    default:
      return StringField;
  }
};

// Yes/No options for boolean questions
const BOOLEAN_OPTIONS = [
  { value: true, label: translate('Yes') },
  { value: false, label: translate('No') },
];

export const ProposalComplianceStepExpanded: FC<StepComponentProps> = (
  props,
) => {
  const proposal = props.params?.proposal;
  const values = props.params?.values;
  const isCompleted = props.params?.isCompleted;
  const isRequired = props.params?.isRequired;
  const isOpen = props.params?.isOpen;
  const onToggle = props.params?.onToggle;
  const { showErrorResponse } = useNotify();

  const {
    data: checklistData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['ProposalChecklist', proposal?.uuid, 'include_all'],
    queryFn: () =>
      proposalProposalsChecklistRetrieve({
        path: { uuid: proposal.uuid },
        query: { include_all: true }, // Get all questions for dynamic visibility
      })
        .then((response) => response.data)
        .catch((err) => {
          const status = err.response?.status;
          if (
            (status === 400 &&
              err.response?.data?.detail === CHECKLIST_NO_CONFIGURED_MSG) ||
            status === 401 ||
            status === 403
          ) {
            // Not configured, or the viewer isn't permitted to see the
            // compliance answers — hide the section silently rather than
            // firing (and, via React Query's default retry, repeating) an
            // error toast.
            return null;
          }
          showErrorResponse(
            err,
            translate('Unable to load compliance checklist.'),
          );
          throw err;
        }),
    enabled: Boolean(proposal?.uuid),
    refetchOnWindowFocus: false,
    staleTime: SHORT_STALE_TIME,
  });

  // Build a map of question UUID to form field name for dependency lookup
  const questionUuidToFieldName = useMemo(() => {
    if (!checklistData?.questions) return {};
    return checklistData.questions.reduce(
      (acc, q) => {
        acc[q.uuid] = `compliance_${q.uuid}`;
        // Also map by description for dependency matching
        acc[q.description] = `compliance_${q.uuid}`;
        return acc;
      },
      {} as Record<string, string>,
    );
  }, [checklistData]);

  // Filter to visible questions
  const visibleQuestions = useMemo(() => {
    if (!checklistData?.questions) return [];
    // The response is a union of array types; a common element type lets the
    // helper keep the question fields
    const questions: Array<(typeof checklistData.questions)[number]> =
      checklistData.questions;
    return getVisibleQuestions(
      questions,
      questionUuidToFieldName,
      values || {},
    );
  }, [checklistData, questionUuidToFieldName, values]);

  // The header counts what submitting needs: the visible required
  // questions. Counted with the optional ones, "9/10 answered" read as one
  // required answer missing when only an optional one was. A checklist with
  // no required question counts all of them.
  const { answeredCount, totalCount, countsRequired } = useMemo(() => {
    if (!visibleQuestions.length || !values) {
      return { answeredCount: 0, totalCount: 0, countsRequired: false };
    }
    const required = visibleQuestions.filter((question) => question.required);
    const counted = required.length ? required : visibleQuestions;
    const answered = counted.filter((question) =>
      isComplianceQuestionAnswered(
        question,
        values[`compliance_${question.uuid}`],
      ),
    ).length;
    return {
      answeredCount: answered,
      totalCount: counted.length,
      countsRequired: required.length > 0,
    };
  }, [visibleQuestions, values]);

  if (!proposal?.uuid) {
    return (
      <AccordionCard
        id="step-compliance"
        title={translate('Compliance checklist')}
        subtitle={translate(
          'Additional questions may appear based on your answers.',
        )}
        isOpen={isOpen}
        onToggle={onToggle}
        actions={
          <StepHeaderContent
            isCompleted={isCompleted}
            isRequired={isRequired}
          />
        }
      >
        <div className="text-center text-quaternary p-3">
          {usesCallVocabulary()
            ? translate('Proposal not available.')
            : translate('Request not available.')}
        </div>
      </AccordionCard>
    );
  }

  if (isLoading) {
    return (
      <AccordionCard
        id="step-compliance"
        title={translate('Compliance checklist')}
        subtitle={translate(
          'Additional questions may appear based on your answers.',
        )}
        isOpen={isOpen}
        onToggle={onToggle}
        actions={
          <StepHeaderContent
            isCompleted={isCompleted}
            isRequired={isRequired}
          />
        }
      >
        <LoadingSpinner />
      </AccordionCard>
    );
  }

  if (error || !checklistData?.questions?.length) {
    return null; // Don't show compliance step if no questions configured
  }

  return (
    <AccordionCard
      id="step-compliance"
      title={translate('Compliance checklist')}
      subtitle={translate(
        'Additional questions may appear based on your answers.',
      )}
      isOpen={isOpen}
      onToggle={onToggle}
      actions={
        <StepHeaderContent
          isCompleted={isCompleted}
          isRequired={isRequired}
          metadata={
            totalCount === 0
              ? undefined
              : countsRequired
                ? translate('{answered}/{total} required answered', {
                    answered: answeredCount,
                    total: totalCount,
                  })
                : translate('{answered}/{total} answered', {
                    answered: answeredCount,
                    total: totalCount,
                  })
          }
        />
      }
    >
      {visibleQuestions.map((question) => {
        const fieldName = `compliance_${question.uuid}`;
        const Component = getFieldComponent(question.question_type);

        // Get field-specific props
        const fieldProps: any = {
          placeholder: ['text_input', 'text_area'].includes(
            question.question_type,
          )
            ? translate('Enter your answer...')
            : undefined,
        };

        if (question.question_type === 'boolean') {
          fieldProps.options = BOOLEAN_OPTIONS;
          fieldProps.simpleValue = true;
          fieldProps.isClearable = true;
        } else if (
          ['single_select', 'multi_select'].includes(question.question_type)
        ) {
          fieldProps.options =
            question.question_options?.map((opt) => ({
              value: opt.uuid,
              label: opt.label,
            })) || [];
          fieldProps.simpleValue = true;
          fieldProps.isMulti = question.question_type === 'multi_select';
          fieldProps.isClearable = !question.required;
        }

        // Check if this is a file upload question
        const isFileQuestion = ['file', 'multiple_files'].includes(
          question.question_type,
        );

        return (
          <FormGroup
            key={question.uuid}
            label={question.description}
            required={question.required}
          >
            {question.dependencies_info && (
              <QuestionDependencyHint
                dependencyInfo={question.dependencies_info}
              />
            )}
            {question.question_type === 'repeating_group' ? (
              <RepeatingGroupField question={question} name={fieldName} />
            ) : isFileQuestion ? (
              <Field
                name={fieldName}
                render={({ input }) => (
                  <ChecklistFileUpload input={input} question={question} />
                )}
              />
            ) : (
              <Field name={fieldName} component={Component} {...fieldProps} />
            )}
            {question.user_guidance && (
              <FormText as="div" variant="muted">
                {question.user_guidance}
              </FormText>
            )}
          </FormGroup>
        );
      })}
    </AccordionCard>
  );
};
