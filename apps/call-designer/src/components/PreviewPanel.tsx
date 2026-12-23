import { ArrowCounterClockwiseIcon, EyeIcon } from '@phosphor-icons/react';
import arrayMutators from 'final-form-arrays';
import { useMemo, useState } from 'react';
import { Form } from 'react-final-form';
import { translate } from 'waldur-i18n-runtime';
import { QueryState, QueryStateQuery } from 'waldur-layout';
import {
  ChecklistQuestionInput,
  ChecklistQuestionList,
  getDependencyCheck,
  getVisibleQuestions,
} from 'waldur-projects';
import { AlertItem, BaseButton, cn, NoResult } from 'waldur-ui';

import {
  dependsOnEarlierAnswer,
  PreviewQuestion,
  previewFieldName,
  previewRoot,
  previewScope,
} from '../preview';

const noSubmit = () => undefined;

/** The chosen part and what leads to it, as the applicant's form shows them
 * for the answers tried so far. */
const PreviewBody = ({
  questions,
  selectedUuid,
  values,
}: {
  questions: PreviewQuestion[];
  selectedUuid: string;
  values: Record<string, unknown>;
}) => {
  const scope = useMemo(
    () => previewScope(questions, selectedUuid),
    [questions, selectedUuid],
  );
  const root = previewRoot(questions, selectedUuid);
  // Shown and hidden by the whole form's answers, as on the proposal form.
  const visible = getVisibleQuestions(questions, previewFieldName, values);
  const meetsDependencies = getDependencyCheck(
    questions,
    previewFieldName,
    values,
  );
  const shown = visible.filter((question) => scope.has(question.uuid));
  const hidden = root && !visible.includes(root);

  return (
    <>
      {hidden && (
        <AlertItem
          variant="info"
          className="mb-4"
          title={translate('Hidden for these answers')}
          body={translate(
            'Applicants see it once the answers below meet its conditions.',
          )}
        />
      )}
      {root && dependsOnEarlierAnswer(root) && (
        <AlertItem
          variant="info"
          className="mb-4"
          title={translate('Depends on an earlier step')}
          body={translate(
            'An answer given in another form decides whether this shows. The preview takes that condition as met.',
          )}
        />
      )}
      <ChecklistQuestionList
        questions={shown}
        renderQuestion={(question) => (
          <div
            className={cn(
              question.uuid === root?.uuid &&
                'rounded-lg outline-2 outline-offset-8 outline-brand outline-dashed',
            )}
            data-testid={
              question.uuid === root?.uuid ? 'preview-selected' : undefined
            }
          >
            <ChecklistQuestionInput
              question={question}
              name={previewFieldName(question)}
              strictPhoneNumbers
              meetsDependencies={meetsDependencies}
            />
          </div>
        )}
      />
    </>
  );
};

interface PreviewPanelProps {
  questions: PreviewQuestion[];
  /** The questions' and conditions' loading: without the conditions, the
   * preview would show questions they hide. */
  loading: QueryStateQuery;
  /** The part chosen in the outline, or the one being added. */
  selectedUuid?: string;
  /** What opens the preview of the whole form. */
  wholeLabel: string;
  onPreviewWhole(): void;
}

/**
 * The chosen part of the form as applicants see it, with the settings panel's
 * unsaved changes. Answers tried here show and hide what depends on them;
 * they are kept while other parts are chosen, and nothing is sent or saved.
 */
export const PreviewPanel = ({
  questions,
  loading,
  selectedUuid,
  wholeLabel,
  onPreviewWhole,
}: PreviewPanelProps) => {
  // A new form for each reset: no answers, none touched.
  const [resets, setResets] = useState(0);

  return (
    <section
      aria-labelledby="preview-heading"
      className="flex min-h-0 flex-col"
      data-testid="preview-panel"
    >
      <div className="flex items-center justify-between gap-3 border-b border-secondary px-6 py-4">
        <h2 id="preview-heading" className="text-lg font-semibold">
          {translate('Preview')}
        </h2>
        <BaseButton
          variant="text-primary"
          size="sm"
          label={translate('Reset')}
          iconNode={<ArrowCounterClockwiseIcon weight="bold" />}
          onClick={() => setResets((count) => count + 1)}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 **:scroll-mb-24">
        {selectedUuid ? (
          <>
            <p className="mb-4 text-sm text-tertiary">
              {translate(
                'As applicants see it. Try answers to see what they show; nothing is saved.',
              )}
            </p>
            <QueryState
              query={loading}
              errorTitle={translate('Could not load the form')}
            >
              {() => (
                <Form
                  key={resets}
                  onSubmit={noSubmit}
                  mutators={{ ...arrayMutators }}
                  subscription={{ values: true }}
                  render={({ values }) => (
                    <PreviewBody
                      questions={questions}
                      selectedUuid={selectedUuid}
                      values={values}
                    />
                  )}
                />
              )}
            </QueryState>
          </>
        ) : (
          <NoResult
            icon={<EyeIcon weight="bold" size={24} />}
            title={translate('Nothing to preview')}
            message={translate(
              'Choose a part of the form to see it as applicants do.',
            )}
            noAction
          />
        )}
      </div>
      <div className="sticky bottom-0 z-10 rounded-b-xl border-t border-secondary bg-primary px-6 py-4">
        <BaseButton
          variant="tertiary"
          label={wholeLabel}
          iconNode={<EyeIcon weight="bold" />}
          onClick={onPreviewWhole}
        />
      </div>
    </section>
  );
};
