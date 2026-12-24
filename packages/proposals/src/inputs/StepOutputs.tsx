import { FC, ReactNode } from 'react';
import { formatDate, formatDateTime, translate } from 'waldur-i18n-runtime';
import {
  Proposal,
  ProposalReview,
  ReleasedReport,
  StepContributionWithAnswers,
  StepInput,
} from 'waldur-js-client';
import { AlertItem, Badge, EmptyState } from 'waldur-ui';

import { contributionTitle } from '../contributions/contributionText';
import { StandingBadge } from '../contributions/StandingBadge';
import { outcomeLabel } from '../outcomes';
import { ReopenedNotice } from '../review/ReopenedNotice';
import { formatScore, overallScaleOf } from '../review/reviewScale';

import { AwaitsResultsBadge } from './AwaitsResultsBadge';
import { StepAnswerValue } from './StepAnswerValue';

/**
 * What earlier steps produced for a proposal, read-only: the reviews and
 * contributions a step reads as its inputs, and the reports released to the
 * applicant. The portal's proposal page and the Expert workspace both draw
 * them; what a viewer may read is the backend's to say.
 */

const REVIEW_COMMENTS: Array<[keyof ProposalReview, () => string]> = [
  ['comment_project_title', () => translate('Project title')],
  ['comment_project_summary', () => translate('Project summary')],
  ['comment_project_description', () => translate('Project description')],
  [
    'comment_project_supporting_documentation',
    () => translate('Supporting documentation'),
  ],
  ['comment_resource_requests', () => translate('Resource requests')],
  ['comment_team', () => translate('Team')],
];

const Paragraph: FC<{ children: string }> = ({ children }) => (
  <p className="mb-0 whitespace-pre-line">{children}</p>
);

const ReviewOutput: FC<{ review: ProposalReview }> = ({ review }) => {
  const comments = REVIEW_COMMENTS.filter(([field]) => review[field]);
  return (
    <div className="border border-secondary rounded-lg p-3 flex flex-col gap-2.5">
      <div className="flex justify-between items-center gap-2.5">
        <h6 className="mb-0">
          {review.reviewer_full_name ||
            review.anonymous_reviewer_name ||
            translate('Reviewer')}
        </h6>
        {review.summary_score !== null &&
          review.summary_score !== undefined && (
            <Badge variant="info" tone="outline">
              {translate('Score {score}', {
                score: formatScore(
                  review.summary_score,
                  overallScaleOf(review),
                ),
              })}
            </Badge>
          )}
      </div>
      <ReopenedNotice reopening={review.reopening} />
      {review.summary_public_comment && (
        <Paragraph>{review.summary_public_comment}</Paragraph>
      )}
      {comments.length > 0 && (
        <dl className="mb-0">
          {comments.map(([field, label]) => (
            <div key={field} className="mb-1.5">
              <dt className="font-semibold">{label()}</dt>
              <dd className="mb-0 whitespace-pre-line">
                {String(review[field])}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {review.summary_private_comment && (
        <div>
          <div className="font-semibold">
            {translate('Private comment (not shown to the applicant)')}
          </div>
          <Paragraph>{review.summary_private_comment}</Paragraph>
        </div>
      )}
    </div>
  );
};

/** One contribution as its readers see it: who gave it, its comment and answers. */
export const ContributionOutput: FC<{
  contribution: StepContributionWithAnswers;
}> = ({ contribution }) => {
  const answers = (contribution.answers ?? []).filter(
    (answer) => answer.answer_display,
  );
  return (
    <div className="border border-secondary rounded-lg p-3 flex flex-col gap-2.5">
      <div className="flex justify-between items-center gap-2.5">
        <span className="flex flex-wrap items-center gap-1.5">
          <h6 className="mb-0">{contributionTitle(contribution)}</h6>
          <StandingBadge assessment={contribution} />
        </span>
        {contribution.submitted_at && (
          <span className="text-quaternary text-xs">
            {translate('Submitted {date}', {
              date: formatDate(contribution.submitted_at),
            })}
          </span>
        )}
      </div>
      {/* Only by name: without its uuid the name is an anonymous label. */}
      {contribution.is_per_offering &&
        !contribution.reopening?.is_being_revised &&
        contribution.contributor_uuid &&
        contribution.contributor_full_name && (
          <span className="text-quaternary text-xs">
            {translate('Submitted by {name}', {
              name: contribution.contributor_full_name,
            })}
          </span>
        )}
      <ReopenedNotice reopening={contribution.reopening} />
      {contribution.comment && <Paragraph>{contribution.comment}</Paragraph>}
      {answers.length > 0 && (
        <dl className="mb-0">
          {answers.map((answer) => (
            <div key={answer.question_uuid} className="mb-1.5">
              <dt className="font-semibold">{answer.question_description}</dt>
              <dd className="mb-0 whitespace-pre-line">
                <StepAnswerValue answer={answer} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
};

/** What one input step produced: its reviews and contributions. */
const InputOutputs: FC<{ output: StepInput; note?: ReactNode }> = ({
  output,
  note,
}) => {
  const { step, reviews, contributions } = output;
  const empty = !reviews.length && !contributions.length;
  return (
    <div className="flex flex-col gap-2.5" data-testid="step-input">
      <div className="flex items-center gap-2.5">
        <h5 className="mb-0">{step.step_name}</h5>
        {step.outcome && (
          <Badge variant="neutral" tone="outline">
            {outcomeLabel(step.outcome)}
          </Badge>
        )}
        {note}
      </div>
      {empty ? (
        <EmptyState
          size="sm"
          message={
            step.status === 'pending'
              ? translate('This step has not started yet.')
              : translate('Nothing to read from this step.')
          }
        />
      ) : (
        <>
          {reviews.map((review) => (
            <ReviewOutput key={review.uuid} review={review} />
          ))}
          {contributions.map((contribution) => (
            <ContributionOutput
              key={contribution.uuid}
              contribution={contribution}
            />
          ))}
        </>
      )}
    </div>
  );
};

/** In place of a step's inputs whose read the backend did not refuse but failed. */
export const StepInputsError: FC = () => (
  <AlertItem
    variant="error"
    type="floating"
    title={translate('Unable to load what the earlier steps produced.')}
  />
);

/** What the input steps of one step produced, a block per input step. */
export const StepInputsList: FC<{
  outputs: StepInput[];
  /** A remark beside an input step's name. */
  renderNote?(step: StepInput['step']): ReactNode;
}> = ({ outputs, renderNote }) => (
  <div className="flex flex-col gap-5">
    {outputs.map((output) => (
      <InputOutputs
        key={output.step.uuid}
        output={output}
        note={renderNote?.(output.step)}
      />
    ))}
  </div>
);

/** One report released to the applicant: its text and contributions. */
export const ReleasedReportBody: FC<{
  proposal: Pick<Proposal, 'state'>;
  report: ReleasedReport;
  /** The applicant reads it once the results are published. */
  withResults?: boolean;
}> = ({ proposal, report, withResults }) => (
  <div className="flex flex-col gap-2.5" data-testid="released-report">
    <div className="flex flex-wrap items-center gap-2.5">
      <h5 className="mb-0">{report.step_name}</h5>
      <span className="text-quaternary text-xs">
        {report.released_by_name
          ? translate('Released {date} by {name}', {
              date: formatDateTime(report.released_at),
              name: report.released_by_name,
            })
          : translate('Released {date}', {
              date: formatDateTime(report.released_at),
            })}
      </span>
      {withResults && <AwaitsResultsBadge proposal={proposal} />}
    </div>
    {report.text && <p className="mb-0 whitespace-pre-line">{report.text}</p>}
    {report.contributions.map((contribution) => (
      <ContributionOutput key={contribution.uuid} contribution={contribution} />
    ))}
  </div>
);
