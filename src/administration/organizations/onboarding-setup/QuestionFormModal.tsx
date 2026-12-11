import arrayMutators from 'final-form-arrays';
import { FC } from 'react';
import { Form } from 'react-final-form';
import {
  Checklist,
  checklistsAdminQuestionOptionsCreate,
  checklistsAdminQuestionOptionsDestroy,
  checklistsAdminQuestionOptionsPartialUpdate,
  checklistsAdminQuestionsCreate,
  checklistsAdminQuestionsUpdate,
  onboardingQuestionMetadataCreate,
  onboardingQuestionMetadataDestroy,
  onboardingQuestionMetadataUpdate,
} from 'waldur-js-client';

import { Tabs, TabsList, TabsTrigger, TabsContent } from 'waldur-ui';

import { SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { QuestionGeneralForm } from '@/marketplace-checklist/checklists/questions/QuestionGeneralForm';
import { shouldRemoveOnboardingMetadata } from '@/marketplace-checklist/onboardingMetadata';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { PredefinedQuestion } from './predefinedQuestions';

interface QuestionFormModalProps {
  resolve: {
    question?: PredefinedQuestion;
    checklistType: 'customer' | 'intent';
    checklist?: Checklist;
    onSave: () => Promise<void>;
  };
}

const emptyQuestion: PredefinedQuestion = {
  description: '',
  user_guidance: '',
  question_type: 'text_input',
  required: false,
  order: 0,
  options: [],
};

export const QuestionFormModal: FC<QuestionFormModalProps> = ({
  resolve: { question, checklistType, checklist, onSave },
}) => {
  const isEdit = Boolean(question);
  const questionMutation = useManagedMutation<any, any, PredefinedQuestion>({
    mutationFn: async (formData) => {
      const questionData: any = {
        checklist: checklist.url,
        description: formData.description,
        user_guidance: formData.user_guidance || '',
        question_type: formData.question_type,
        required: formData.required,
        order: formData.order,
      };

      // This editor does not show the count limits, so it keeps the stored
      // ones and clears only those the server would refuse after a change of
      // type or of "required".
      if (formData.question_type !== 'multi_select') {
        questionData.min_selections = null;
        questionData.max_selections = null;
      } else if (!formData.required) {
        questionData.min_selections = null;
      }
      if (formData.question_type !== 'multiple_files' || !formData.required) {
        questionData.min_files_count = null;
      }
      // This editor does not show the page limit, so it keeps the stored one
      // and clears it only where the server would refuse it after a change
      // of type.
      if (!['file', 'multiple_files'].includes(formData.question_type)) {
        questionData.max_pdf_pages = null;
      }

      if (formData.min_value !== undefined) {
        questionData.min_value = String(formData.min_value);
      }
      if (formData.max_value !== undefined) {
        questionData.max_value = String(formData.max_value);
      }

      let savedQuestion;

      if (isEdit && question?.uuid) {
        // Update existing question
        savedQuestion = await checklistsAdminQuestionsUpdate({
          path: { uuid: question.uuid },
          body: questionData,
        }).then((res) => res.data);
      } else {
        // Create new question
        savedQuestion = await checklistsAdminQuestionsCreate({
          body: questionData,
        }).then((res) => res.data);
      }

      const isSelectType = ['single_select', 'multi_select'].includes(
        formData.question_type,
      );

      if (isSelectType) {
        const nextOptions = (formData.options || []).map((label, order) => ({
          label,
          order,
        }));
        const previousOptions = [...(question?.question_options || [])].sort(
          (a, b) => a.order - b.order,
        );

        const optionsCount = previousOptions.length;
        const optionsToCreate = nextOptions.slice(optionsCount);
        const optionsToUpdate = nextOptions.filter((opt, index) => {
          const previous = previousOptions[index];
          if (!previous) {
            return false;
          }
          return previous.label !== opt.label || previous.order !== opt.order;
        });
        const optionsToDelete = previousOptions.slice(nextOptions.length);

        const optionRequests = [];

        for (const opt of optionsToCreate) {
          optionRequests.push(
            checklistsAdminQuestionOptionsCreate({
              body: {
                question: savedQuestion.url,
                label: opt.label,
                order: opt.order,
              },
            }),
          );
        }

        for (const opt of optionsToUpdate) {
          const previous = previousOptions.find(
            (item) => item.order === opt.order,
          );
          if (!previous) {
            continue;
          }
          optionRequests.push(
            checklistsAdminQuestionOptionsPartialUpdate({
              path: { uuid: previous.uuid },
              body: {
                label: opt.label,
                order: opt.order,
              },
            }),
          );
        }

        for (const opt of optionsToDelete) {
          optionRequests.push(
            checklistsAdminQuestionOptionsDestroy({
              path: { uuid: opt.uuid },
            }),
          );
        }

        await Promise.all(optionRequests);
      } else if (question?.question_options?.length) {
        // If question type changed from select to another type, remove stale options.
        await Promise.all(
          question.question_options.map((opt) =>
            checklistsAdminQuestionOptionsDestroy({ path: { uuid: opt.uuid } }),
          ),
        );
      }

      // Create or update metadata
      if (formData.maps_to_customer_field || formData.intent_field) {
        if (isEdit && question?.metadata_uuid) {
          // Update existing metadata
          await onboardingQuestionMetadataUpdate({
            path: { uuid: question.metadata_uuid },
            body: {
              question: savedQuestion.url,
              maps_to_customer_field: formData.maps_to_customer_field || '',
              intent_field: formData.intent_field || '',
            },
          });
        } else {
          // Create new metadata
          await onboardingQuestionMetadataCreate({
            body: {
              question: savedQuestion.url,
              maps_to_customer_field: formData.maps_to_customer_field || '',
              intent_field: formData.intent_field || '',
            },
          });
        }
      } else if (
        isEdit &&
        shouldRemoveOnboardingMetadata(formData, question?.metadata_uuid)
      ) {
        await onboardingQuestionMetadataDestroy({
          path: { uuid: question.metadata_uuid },
        });
      }
    },
    successMessage: isEdit
      ? translate('Question has been updated.')
      : translate('Question has been created.'),
    errorMessage: isEdit
      ? translate('Failed to update question.')
      : translate('Failed to create question.'),
    refetch: onSave,
  });

  // Map checklistType to checklist_type format
  const mockChecklist = {
    uuid: checklist?.uuid || 'mock',
    url: checklist?.url || 'mock',
    checklist_type:
      checklistType === 'customer'
        ? ('onboarding_customer' as const)
        : ('onboarding_intent' as const),
  };

  return (
    <Form
      onSubmit={(values) => questionMutation.mutateAsync(values)}
      mutators={{ ...arrayMutators }}
      initialValues={question || emptyQuestion}
      render={({ handleSubmit, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              isEdit ? translate('Edit question') : translate('Add question')
            }
            bodyClassName="h-[500px] max-h-[500px]"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={questionMutation.isPending}
                  disabled={!values.description || !values.question_type}
                  label={translate('Save')}
                />
              </>
            }
          >
            <Tabs mount="all" defaultValue="general">
              <TabsList className="mb-4">
                <TabsTrigger value="general">
                  {translate('General')}
                </TabsTrigger>
              </TabsList>
              <div className="tab-content">
                <TabsContent value="general">
                  <QuestionGeneralForm
                    values={values}
                    checklist={mockChecklist}
                  />
                </TabsContent>
              </div>
            </Tabs>
          </ModalDialog>
        </form>
      )}
    />
  );
};
