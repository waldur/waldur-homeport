import { FC } from 'react';
import { Form } from 'react-final-form';
import { Answer, QuestionWithAnswer } from 'waldur-js-client';

import { SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ParsedAnswer } from '@/project/metadata/ParsedAnswer';

interface AnswerReviewDialogProps {
  resolve: {
    question: QuestionWithAnswer;
    offeringUserUuid: string;
    answer?: Answer;
    refetch?(): void;
  };
}

export const AnswerReviewDialog: FC<AnswerReviewDialogProps> = ({
  resolve,
}) => {
  const onSubmitMutation = useManagedMutation<any, any, { comment: string }>({
    mutationFn: (formData) =>
      Promise.resolve({
        path: { uuid: resolve.offeringUserUuid },
        body: { comment: formData.comment },
      }),
    successMessage: translate('Review submitted.'),
    errorMessage: translate('Unable to submit review'),
    refetch: resolve.refetch,
  });

  return (
    <Form<{ comment: string }>
      onSubmit={(values) => onSubmitMutation.mutateAsync(values)}
    >
      {({ invalid, handleSubmit, submitting }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Review')}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  disabled={invalid}
                  submitting={submitting}
                  label={translate('Save')}
                  variant="primary"
                />
              </>
            }
          >
            <h6 className="font-medium mb-2.5">{translate('Question')}:</h6>
            <p className="text-secondary text-sm mb-5">
              {resolve.question.description}
            </p>
            <h6 className="font-medium mb-2.5">{translate('Answer')}:</h6>
            {/* A div: a rich-text answer renders paragraphs of its own. */}
            <div className="text-secondary text-sm">
              <ParsedAnswer
                question={resolve.question as any}
                answer={resolve.question.existing_answer as any}
              />
            </div>
            <hr />
            <TextGroup
              name="comment"
              placeholder={translate('Enter a description...')}
              label={translate('Comment')}
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
