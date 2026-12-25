import { FC } from 'react';
import { formatDate, translate } from 'waldur-i18n-runtime';
import {
  EarlierReport as EarlierReportData,
  ProposalWorkflowStepInstance,
} from 'waldur-js-client';
import { AlertItem, Badge, BaseButton, EmptyState } from 'waldur-ui';

import { outcomeLabel } from '../outcomes';

import { useEarlierReports } from './queries';
import { StepAnswerList } from './StepAnswerList';

const ReportBody: FC<{ report: EarlierReportData }> = ({ report }) => {
  const hasAnswers = report.answers.some((answer) => answer.answer_display);
  return (
    <div className="border border-secondary rounded-lg p-3 flex flex-col gap-2.5">
      <div className="flex justify-between items-center gap-2.5">
        <h6 className="mb-0">{report.step_name}</h6>
        {report.completed_on && (
          <span className="text-quaternary text-xs">
            {translate('Completed {date}', {
              date: formatDate(report.completed_on),
            })}
          </span>
        )}
      </div>
      {hasAnswers ? (
        <StepAnswerList answers={report.answers} />
      ) : (
        <p className="mb-0">{translate('The report had no answers.')}</p>
      )}
      {report.decision_outcome && (
        <div>
          <div className="flex items-center gap-2.5">
            <span className="font-semibold">
              {translate('Decision on the earlier proposal')}
            </span>
            <Badge variant="neutral" shape="pill" tone="outline">
              {outcomeLabel(report.decision_outcome)}
            </Badge>
          </div>
          {report.decision_feedback && (
            <p className="mb-0 whitespace-pre-line">
              {report.decision_feedback}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

interface EarlierReportProps {
  proposalUuid: string;
  step: Pick<
    ProposalWorkflowStepInstance,
    'call_step_uuid' | 'starts_from_resubmission'
  >;
}

const EarlierReportSection: FC<EarlierReportProps> = ({
  proposalUuid,
  step,
}) => {
  const { data, isError, isFetching, refetch } = useEarlierReports(
    proposalUuid,
    step.call_step_uuid,
  );
  if (!data && !isError) return null;
  return (
    <section
      aria-label={translate('Report on the earlier proposal')}
      className="flex flex-col gap-2.5"
      data-testid="earlier-report"
    >
      <h5 className="mb-0">{translate('Report on the earlier proposal')}</h5>
      {isError ? (
        <AlertItem
          variant="error"
          type="floating"
          title={translate(
            'Unable to load the report on the earlier proposal.',
          )}
          actions={
            <BaseButton
              label={translate('Try again')}
              variant="tertiary"
              size="sm"
              pending={isFetching}
              onClick={() => refetch()}
            />
          }
        />
      ) : data.length > 0 ? (
        <>
          <p className="mb-0 text-tertiary">
            {translate(
              'This proposal resubmits an earlier one. The form starts from the answers below; check them against the new proposal.',
            )}
          </p>
          {data.map((report, index) => (
            <ReportBody key={index} report={report} />
          ))}
        </>
      ) : (
        <EmptyState
          size="sm"
          message={translate(
            'The proposal resubmits an earlier one, which has no report from this step.',
          )}
        />
      )}
    </section>
  );
};

/**
 * On a proposal confirmed to resubmit an earlier one: the report the same
 * step gave the earlier proposal, which the form starts from. It names
 * neither that proposal nor who evaluated it. Nothing on any other proposal,
 * or for whoever holds no work on the step.
 */
export const EarlierReport: FC<EarlierReportProps> = (props) =>
  props.step.starts_from_resubmission ? (
    <EarlierReportSection {...props} />
  ) : null;
