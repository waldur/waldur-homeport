import { FC, useMemo } from 'react';
import { Field, Form } from 'react-final-form';
import {
  proposalReviewsPartialUpdate,
  proposalReviewsSubmit,
} from 'waldur-js-client';

import { ReopenedNotice } from 'waldur-proposals';
import {
  BaseButton,
  FormHeading,
  FormText,
  NumberInput,
  SegmentedControl,
} from 'waldur-ui';

import { SubmitButton, TextGroup } from '@/form';
import { SwitchField } from '@/form/SwitchField';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { CoiDeclaration } from '@/proposals/coi-declaration/CoiDeclaration';
import {
  criterionLabel,
  hasUnequalWeights,
  summedMax,
  weightedOverall,
  weightedSum,
} from '@/proposals/review/criteriaScore';
import {
  formatScoreNumber,
  isSummedReview,
  picksFromSegments,
  picksWithStars,
  reviewScaleOf,
  ReviewScale,
  scaleScores,
  scoreRefusal,
} from '@/proposals/review/reviewScale';
import { ProposalReview } from '@/proposals/types';

import { RateStars } from './RateStars';

interface ReviewFormValues {
  summary_score?: number | string;
  /** Per-criterion scores, keyed by scoreKey(criterion uuid). */
  scores?: Record<string, number | string>;
  summary_public_comment?: string;
  summary_private_comment?: string;
  coi_confirmed?: boolean;
}

type Criterion = NonNullable<ProposalReview['criteria']>[number];

// A criterion's form key. Its UUID alone may look like a number, which
// final-form would read as an array index.
const scoreKey = (uuid: string) => `c${uuid}`;

// A score as the form holds it, typed or picked. 0 is a score on a scale
// from 0, so only a missing value is unrated.
const scoreOf = (raw: number | string | null | undefined): number | null => {
  if (raw === null || raw === undefined || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
};

const criterionScore = (criterion: Criterion, values: ReviewFormValues) =>
  scoreOf(values.scores?.[scoreKey(criterion.uuid)]);

const criteriaScores = (criteria: Criterion[], values: ReviewFormValues) =>
  Object.fromEntries(
    criteria.map((criterion) => [
      criterion.uuid,
      criterionScore(criterion, values),
    ]),
  );

const unscoredCriteria = (criteria: Criterion[], values: ReviewFormValues) =>
  criteria.filter((criterion) => criterionScore(criterion, values) === null);

const offScaleReason = () =>
  translate('Correct the scores that are not on the scale.');

/** How the overall score comes from the criteria, before one is rated. */
const describeOverall = (summed: boolean, weighted: boolean) => {
  if (summed) {
    return weighted
      ? translate('The overall score is the weighted sum of the criteria.')
      : translate('The overall score is the sum of the criteria.');
  }
  return weighted
    ? translate('The overall score is the weighted average of the criteria.')
    : translate('The overall score is the average of the criteria.');
};

const RatingField: FC<{
  name: string;
  label: string;
  scale: ReviewScale;
  heading?: boolean;
}> = ({ name, label, scale, heading }) => (
  <Field<number | string>
    name={name}
    validate={(raw) => {
      // Picked scores are the scale's own; a typed one may not be.
      const typed = scoreOf(raw);
      return typed === null ? undefined : scoreRefusal(typed, scale);
    }}
  >
    {({ input, meta }) => {
      const value = scoreOf(input.value);
      const labelId = `rating-${name.replace(/\W/g, '-')}-label`;
      return (
        <div
          className={
            heading ? undefined : 'flex flex-wrap items-center gap-x-3 gap-y-1'
          }
        >
          {heading ? (
            <FormHeading id={labelId}>{label}</FormHeading>
          ) : (
            <span id={labelId} className="text-primary min-w-40 grow">
              {label}
            </span>
          )}
          {picksWithStars(scale) ? (
            <div className="flex items-center gap-3">
              <div role="group" aria-labelledby={labelId}>
                <RateStars
                  count={scale.max}
                  size={20}
                  edit
                  isHalf={false}
                  value={value ?? 0}
                  label={label}
                  onChange={(next) => input.onChange(next)}
                />
              </div>
              <span className="text-secondary mt-1.5 min-w-14">
                {value === 1
                  ? translate('1 star')
                  : translate('{count} stars', { count: value ?? 0 })}
              </span>
            </div>
          ) : picksFromSegments(scale) ? (
            // A block of its own, as the stars have: the inline-block heading
            // would otherwise share its line.
            <div>
              <SegmentedControl<string>
                aria-labelledby={labelId}
                size="sm"
                options={scaleScores(scale).map((score) => ({
                  value: String(score),
                  label: formatScoreNumber(score),
                }))}
                value={value === null ? '' : String(value)}
                onValueChange={(next) => input.onChange(Number(next))}
              />
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-3">
                {/* The width is the group's, so that its icon and steppers
                    stay next to the number. */}
                <div className="w-32">
                  <NumberInput
                    aria-labelledby={labelId}
                    min={scale.min}
                    max={scale.max}
                    step={scale.step}
                    invalid={Boolean(meta.error)}
                    value={input.value ?? ''}
                    onValueChange={(next) => input.onChange(next)}
                  />
                </div>
                <span className="text-secondary min-w-14">
                  {translate('of {max}', { max: formatScoreNumber(scale.max) })}
                </span>
              </div>
              {meta.error && (
                <FormText
                  as="div"
                  variant="danger"
                  role="alert"
                  className="mt-1"
                >
                  {meta.error}
                </FormText>
              )}
            </div>
          )}
        </div>
      );
    }}
  </Field>
);

interface SubmitReviewDialogProps {
  resolve: {
    review: ProposalReview;
    refetch?(): void;
  };
}

// Reviewers write and submit their review here instead of an inline page form:
// the proposal content stays visible on the page while the score/comments are
// entered in this focused modal.
export const SubmitReviewDialog: FC<SubmitReviewDialogProps> = ({
  resolve,
}) => {
  const { review, refetch } = resolve;

  // The call requires each reviewer to attest absence of conflict of interest
  // before their review can be submitted (a configured workflow-step flag).
  // One given when accepting the assignment stands: it is not asked again.
  const coiRequired =
    Boolean(review.coi_confirmation_required) && !review.coi_confirmed;

  // A step with criteria is rated per criterion, and the backend derives the
  // summary score from them; otherwise the review has a single rating.
  const criteria = useMemo(
    () => [...(review.criteria ?? [])].sort((a, b) => a.order - b.order),
    [review.criteria],
  );
  const hasCriteria = criteria.length > 0;
  const scale = reviewScaleOf(review);
  const summed = isSummedReview(review);

  const initialValues: ReviewFormValues = {
    summary_score: review.summary_score ?? undefined,
    summary_public_comment: review.summary_public_comment,
    summary_private_comment: review.summary_private_comment,
    scores: Object.fromEntries(
      criteria
        .filter((criterion) => review.criteria_scores?.[criterion.uuid] != null)
        .map((criterion) => [
          scoreKey(criterion.uuid),
          review.criteria_scores[criterion.uuid],
        ]),
    ),
  };

  // coi_confirmed is only writable via the submit action, not the draft PATCH.
  const draftBody = (values: ReviewFormValues) => ({
    ...(hasCriteria
      ? { criteria_scores: criteriaScores(criteria, values) }
      : { summary_score: scoreOf(values.summary_score) }),
    summary_public_comment: values.summary_public_comment,
    summary_private_comment: values.summary_private_comment,
  });

  const saveDraft = useManagedMutation<any, any, ReviewFormValues>({
    mutationFn: (values) =>
      proposalReviewsPartialUpdate({
        path: { uuid: review.uuid },
        body: draftBody(values),
      }),
    successMessage: translate('Review saved as draft.'),
    errorMessage: translate('Unable to save review.'),
    refetch,
    // Keep the modal open so the reviewer can keep editing before submitting.
    closeModal: false,
  });

  const submitReview = useManagedMutation<any, any, ReviewFormValues>({
    mutationFn: async (values) => {
      // Persist the latest score/comments, then transition the review to
      // submitted (carrying the COI attestation) in a single user action.
      await proposalReviewsPartialUpdate({
        path: { uuid: review.uuid },
        body: draftBody(values),
      });
      return proposalReviewsSubmit({
        path: { uuid: review.uuid },
        body: coiRequired ? { coi_confirmed: values.coi_confirmed } : {},
      });
    },
    successMessage: translate('Proposal review submitted successfully.'),
    errorMessage: translate('Unable to submit review.'),
    refetch,
  });

  const pending = saveDraft.isPending || submitReview.isPending;

  return (
    <Form<ReviewFormValues>
      onSubmit={(values) => submitReview.mutate(values)}
      initialValues={initialValues}
    >
      {({ handleSubmit, values, hasValidationErrors }) => {
        const unscored = hasCriteria ? unscoredCriteria(criteria, values) : [];
        // The summary score the backend derives: the criteria's weighted
        // average, on the nearest score of the scale, or their sum.
        const scoreOfCriterion = (criterion: Criterion) =>
          criterionScore(criterion, values);
        const overall = !hasCriteria
          ? null
          : summed
            ? weightedSum(criteria, scoreOfCriterion)
            : weightedOverall(criteria, scoreOfCriterion, scale);
        const coiMissing = coiRequired && !values.coi_confirmed;
        return (
          <form onSubmit={handleSubmit}>
            <ModalDialog
              title={translate('Submit review')}
              footer={
                <>
                  <CloseDialogButton variant="tertiary" />
                  <BaseButton
                    variant="secondary"
                    label={translate('Save as draft')}
                    onClick={() => saveDraft.mutate(values)}
                    pending={saveDraft.isPending}
                    disabled={pending || hasValidationErrors}
                    disabledReason={
                      hasValidationErrors
                        ? offScaleReason()
                        : translate('Please wait...')
                    }
                    size="lg"
                  />
                  <SubmitButton
                    submitting={submitReview.isPending}
                    disabled={
                      pending ||
                      coiMissing ||
                      unscored.length > 0 ||
                      hasValidationErrors
                    }
                    disabledReason={
                      hasValidationErrors
                        ? offScaleReason()
                        : unscored.length > 0
                          ? translate(
                              'Rate every criterion to submit: {names}.',
                              {
                                names: unscored.map((c) => c.name).join(', '),
                              },
                            )
                          : coiMissing
                            ? translate(
                                'Confirm absence of conflict of interest to submit.',
                              )
                            : undefined
                    }
                    label={translate('Submit review')}
                  />
                </>
              }
            >
              <ReopenedNotice
                own
                reopening={review.reopening}
                className="mb-5.5"
              />
              {hasCriteria ? (
                <div className="mb-5.5">
                  <FormHeading>{translate('Rate each criterion')}</FormHeading>
                  <div className="flex flex-col gap-2">
                    {criteria.map((criterion) => (
                      <RatingField
                        key={criterion.uuid}
                        name={`scores.${scoreKey(criterion.uuid)}`}
                        label={criterionLabel(criterion, criteria)}
                        scale={scale}
                      />
                    ))}
                  </div>
                  <div className="text-secondary mt-2">
                    {overall !== null
                      ? translate('Overall score: {score} of {max}', {
                          score: formatScoreNumber(overall),
                          max: formatScoreNumber(
                            summed ? summedMax(criteria, scale) : scale.max,
                          ),
                        })
                      : describeOverall(summed, hasUnequalWeights(criteria))}
                  </div>
                </div>
              ) : (
                <div className="mb-5.5">
                  <RatingField
                    name="summary_score"
                    label={translate('Rate')}
                    scale={scale}
                    heading
                  />
                </div>
              )}
              <TextGroup
                name="summary_public_comment"
                maxLength={1000}
                label={translate('Comments')}
                placeholder={translate('Add your comment here')}
              />
              <TextGroup
                name="summary_private_comment"
                maxLength={1000}
                label={translate('Notes (not visible to user)')}
                placeholder={translate('Add your notes here')}
              />
              {coiRequired && (
                <div className="mt-3">
                  <CoiDeclaration
                    text={review.coi_declaration_text}
                    fallback={null}
                  />
                  <Field name="coi_confirmed" type="checkbox">
                    {(props) => (
                      <SwitchField
                        {...props}
                        label={
                          review.coi_declaration_text
                            ? translate('I confirm the declaration above')
                            : translate(
                                'I confirm I have no conflict of interest with this proposal',
                              )
                        }
                      />
                    )}
                  </Field>
                </div>
              )}
            </ModalDialog>
          </form>
        );
      }}
    </Form>
  );
};
