import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { ProposalFieldLabels } from 'waldur-js-client';
import { ParsedAnswer } from 'waldur-projects';
import { AlertItem, BaseButton } from 'waldur-ui';

import {
  isCompleteScienceField,
  ScienceFieldRow,
} from '../applicationForm/scienceFields';
import { useScienceSubDomains } from '../applicationForm/useScienceSubDomains';
import {
  getFieldLabel,
  LabelledField,
} from '../configuration/proposalFieldCopy';
import {
  complianceFieldName,
  isComplianceAnswerFilled,
} from '../stepForm/answers';

import { SAVE_CONFLICTS_ID } from './Autosave';
import { FieldConflict } from './versionedSave';

const ScienceFields = ({ rows }: { rows: ScienceFieldRow[] }) => {
  const { data: subDomains = [] } = useScienceSubDomains();
  return (
    <ul className="list-none p-0 m-0">
      {rows.filter(isCompleteScienceField).map((row, index) => (
        <li key={index}>
          {subDomains.find(({ uuid }) => uuid === row.sub_domain)?.label}{' '}
          {row.share}%
        </li>
      ))}
    </ul>
  );
};

const Value = ({
  field,
  question,
  value,
}: {
  field: string;
  question?: any;
  value: unknown;
}) => {
  if (!isComplianceAnswerFilled(value)) {
    return <em className="text-quaternary">{translate('Empty')}</em>;
  }
  if (question) {
    return (
      <ParsedAnswer
        question={question}
        answer={{ answer_data: value } as any}
      />
    );
  }
  if (field === 'science_fields') {
    return <ScienceFields rows={value as ScienceFieldRow[]} />;
  }
  if (field === 'requested_duration_months') {
    return <>{translate('{count} months', { count: value as number })}</>;
  }
  return <>{String(value)}</>;
};

const Version = ({
  title,
  action,
  children,
}: {
  title: string;
  action: ReactNode;
  children: ReactNode;
}) => (
  <section
    aria-label={title}
    className="flex flex-col flex-1 min-w-0 gap-2 rounded-md border border-solid border-secondary bg-card p-3"
  >
    <p className="mb-0 text-sm font-semibold text-secondary">{title}</p>
    <div className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words grow">
      {children}
    </div>
    <div>{action}</div>
  </section>
);

/** The fields someone else saved while the user changed them, each with both
 * versions to pick from. Until then neither replaces the other. */
export const SaveConflicts = ({
  conflicts,
  values,
  questions = [],
  labels,
  onKeepMine,
  onTakeTheirs,
}: {
  conflicts: FieldConflict[];
  values: Record<string, unknown>;
  questions?: any[];
  labels?: ProposalFieldLabels | null;
  onKeepMine(conflict: FieldConflict): void;
  onTakeTheirs(conflict: FieldConflict): void;
}) => {
  if (!conflicts.length) return null;
  return (
    <div
      id={SAVE_CONFLICTS_ID}
      tabIndex={-1}
      className="mb-4 flex flex-col gap-3 outline-none"
      data-testid="save-conflicts"
    >
      {conflicts.map((conflict) => {
        const { field, current, savedBy } = conflict;
        const question = questions.find(
          (item) => complianceFieldName(item) === field,
        );
        const label = question
          ? question.description
          : field === 'requested_duration_months'
            ? translate('Project duration')
            : getFieldLabel(field as LabelledField, labels);
        return (
          <AlertItem
            key={field}
            variant="warning"
            type="floating"
            title={
              savedBy
                ? translate(
                    '{name} changed “{field}” while you were editing it',
                    {
                      name: savedBy,
                      field: label,
                    },
                  )
                : translate(
                    '“{field}” was changed by someone else while you were editing it',
                    { field: label },
                  )
            }
            body={
              <>
                <p className="mb-3">
                  {translate(
                    'Your version is not saved. Choose which one to keep.',
                  )}
                </p>
                <div className="flex flex-col md:flex-row gap-3">
                  <Version
                    title={translate('Your version')}
                    action={
                      <BaseButton
                        label={translate('Keep mine')}
                        variant="secondary"
                        size="sm"
                        onClick={() => onKeepMine(conflict)}
                      />
                    }
                  >
                    <Value
                      field={field}
                      question={question}
                      value={values[field]}
                    />
                  </Version>
                  <Version
                    title={translate('Saved version')}
                    action={
                      <BaseButton
                        label={translate('Use the saved one')}
                        variant="secondary"
                        size="sm"
                        onClick={() => onTakeTheirs(conflict)}
                      />
                    }
                  >
                    <Value
                      field={field}
                      question={question}
                      value={current.value}
                    />
                  </Version>
                </div>
              </>
            }
          />
        );
      })}
    </div>
  );
};
