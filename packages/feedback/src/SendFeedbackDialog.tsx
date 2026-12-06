import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { useMutation } from '@tanstack/react-query';
import { FC, useState } from 'react';
import { Field, Form } from 'react-final-form';
import { formDataOptions } from 'waldur-api-client';
import { FormGroup, SubmitButton, TextGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
// waldur-js-client is deliberately absent from this package's package.json —
// see the comment on the same import in packages/api-client/src/requestHelpers.ts.
import { feedbackReportsCreate } from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import {
  BaseButton,
  CloseDialogButton,
  ModalDialog,
  ProgressSteps,
  RadioGroup,
  SafeMarkdown,
  useMediaQuery,
  useModal,
} from 'waldur-ui';

import { getSentimentOptions } from './labels';
import { ReviewStep } from './ReviewStep';
import { ShowStep } from './ShowStep';
import { FeedbackDraft, WidgetDialogResolve, WidgetStep } from './types';

const commentRequired = (values: FeedbackDraft) =>
  values.sentiment !== 'positive';

export const SendFeedbackDialog: FC<{ resolve: WidgetDialogResolve }> = ({
  resolve: {
    collector,
    draft,
    pickElement,
    captureScreenshot,
    uploadScreenshot,
    editScreenshot,
    onSent,
  },
}) => {
  const { closeDialog } = useModal();
  const { showSuccess, showErrorResponse } = useNotify();
  // No screenshots on narrow screens, where the editor has no room.
  const isWide = useMediaQuery('(min-width: 768px)');
  const allowScreenshots = collector.allow_screenshots && isWide;
  // Pointing, a screenshot and an upload are three ways to show the same
  // thing, so they share one step.
  const steps: WidgetStep[] = ['sentiment', 'show', 'comment', 'review'];
  const [step, setStep] = useState<WidgetStep>(
    steps.includes(draft.step) ? draft.step : 'sentiment',
  );
  const index = steps.indexOf(step);

  const labels: Record<WidgetStep, string> = {
    sentiment: translate('Topic'),
    show: translate('Show where'),
    comment: translate('Comment'),
    review: translate('Review'),
  };

  const sendMutation = useMutation({
    mutationFn: async (values: FeedbackDraft) => {
      const context = Object.fromEntries(
        Object.entries({ ...values.context, element: values.element }).filter(
          ([key, value]) =>
            value !== undefined &&
            !values.removed.includes(key as keyof FeedbackDraft['context']),
        ),
      );
      const screenshot = allowScreenshots ? values.screenshot?.blob : undefined;
      await feedbackReportsCreate({
        body: {
          collector: collector.uuid,
          sentiment: values.sentiment,
          comment: values.comment ?? '',
          context,
          screenshot,
        },
        // A screenshot goes up as a file; without one the body stays JSON.
        ...(screenshot ? formDataOptions : {}),
      });
    },
    onSuccess: () => {
      closeDialog();
      showSuccess(translate('Thank you! Your feedback has been sent.'));
      onSent?.();
    },
    onError: (error) =>
      showErrorResponse(error, translate('Unable to send your feedback.')),
  });

  return (
    <Form<FeedbackDraft>
      // Enter in a field submits the form; only the Review step sends.
      onSubmit={(values) =>
        step === 'review'
          ? sendMutation.mutateAsync(values).catch(() => undefined)
          : undefined
      }
      validate={(values) =>
        !values.sentiment
          ? { sentiment: translate('Choose what your feedback is about.') }
          : commentRequired(values) && !values.comment?.trim()
            ? { comment: translate('Describe what you noticed.') }
            : {}
      }
      initialValues={draft}
      render={({ handleSubmit, submitting, invalid, values }) => {
        const missing =
          step === 'sentiment' && !values.sentiment
            ? translate('Choose what your feedback is about.')
            : step === 'comment' &&
                commentRequired(values) &&
                !values.comment?.trim()
              ? translate('Describe what you noticed.')
              : undefined;
        const current = { ...values, step };
        return (
          <form onSubmit={handleSubmit}>
            <ModalDialog
              title={translate('Send feedback')}
              subtitle={collector.name}
              footer={
                <>
                  {index > 0 && (
                    <BaseButton
                      variant="tertiary"
                      size="lg"
                      className="min-w-dialog-action me-auto"
                      label={translate('Back')}
                      iconNode={<CaretLeftIcon weight="bold" />}
                      onClick={() => setStep(steps[index - 1])}
                    />
                  )}
                  <CloseDialogButton />
                  {step === 'review' ? (
                    <SubmitButton
                      disabled={invalid}
                      disabledReason={translate(
                        'Go back and fill in the required steps.',
                      )}
                      submitting={submitting}
                      label={translate('Send')}
                    />
                  ) : (
                    <BaseButton
                      variant="primary"
                      size="lg"
                      className="min-w-dialog-action"
                      label={translate('Next')}
                      iconNode={<CaretRightIcon weight="bold" />}
                      iconRight
                      disabled={Boolean(missing)}
                      disabledReason={missing}
                      onClick={() => setStep(steps[index + 1])}
                    />
                  )}
                </>
              }
            >
              <ProgressSteps
                className="mb-6"
                bgClass="bg-primary"
                activeIndex={index}
                steps={steps.map((key) => ({
                  key,
                  label: labels[key],
                  completed: false,
                }))}
              />

              {/* One height for every step, so the dialog does not jump
                  between them; a longer step scrolls inside. */}
              <div className="h-[min(440px,55vh)] overflow-y-auto">
                {step === 'sentiment' && (
                  <>
                    {collector.intro ? (
                      <div className="mb-5 text-sm text-quaternary">
                        <SafeMarkdown text={collector.intro} />
                      </div>
                    ) : null}
                    <FormGroup
                      label={translate('What is your feedback about?')}
                      required
                      spaceless
                    >
                      <Field
                        name="sentiment"
                        render={({ input }) => (
                          <RadioGroup
                            options={getSentimentOptions()}
                            value={input.value || undefined}
                            onValueChange={input.onChange}
                            name={input.name}
                          />
                        )}
                      />
                    </FormGroup>
                  </>
                )}

                {step === 'show' && (
                  <ShowStep
                    allowScreenshots={allowScreenshots}
                    onPoint={() => pickElement(current)}
                    onCapture={() => captureScreenshot(current)}
                    onUpload={(image) => uploadScreenshot(current, image)}
                    onEdit={() => editScreenshot(current)}
                  />
                )}

                {step === 'comment' && (
                  <TextGroup
                    name="comment"
                    label={translate('Comment')}
                    required={commentRequired(values)}
                    description={translate(
                      'What did you expect, and what happened instead?',
                    )}
                    rows={6}
                    placeholder={translate('Your feedback…')}
                    spaceless
                  />
                )}

                {step === 'review' && <ReviewStep />}
              </div>
            </ModalDialog>
          </form>
        );
      }}
    />
  );
};
