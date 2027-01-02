import { getIn, Mutator } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { FC, ReactNode, useEffect, useRef, useState } from 'react';
import { Form, FormSpy } from 'react-final-form';
import { SubmitButton } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { Checklist, QuestionAdmin } from 'waldur-js-client';
import {
  AlertItem,
  BaseButton,
  Checkbox,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  CloseDialogButton,
  ModalDialog,
} from 'waldur-ui';

import { useAnsweredLock } from './answeredLock';
import { QUESTION_FORM_FLAGS } from './questionFormFlags';
import { QuestionGeneralForm } from './QuestionGeneralForm';
import { QuestionGuidanceForm } from './QuestionGuidanceForm';
import { QuestionReviewTriggersForm } from './QuestionReviewTriggersForm';
import { isDisplayOnlyQuestionType } from './questionTypes';
import { QuestionVisibilityForm } from './QuestionVisibilityForm';
import { AtLeast, ChecklistQuestionForm, VisibilityQuestion } from './types';

interface QuestionFormProps {
  title: string;
  initialValues: ChecklistQuestionForm;
  isEdit: boolean;
  // Resolves true once the question is stored; false keeps the form open.
  onSubmit(values: ChecklistQuestionForm): Promise<boolean>;
  onDone(): void;
  checklist?: AtLeast<Checklist, 'uuid' | 'url'>;
  // The saved question, left out of its own visibility conditions.
  question?: AtLeast<QuestionAdmin, 'uuid'>;
  visibilityQuestions?: VisibilityQuestion[];
  // Unsaved questions: no answer guidance, no review triggers, no order.
  local?: boolean;
  // A dialog of its own, or a panel beside the page (the Call designer app).
  layout?: 'dialog' | 'panel';
  // The panel's Cancel and Escape; the dialog closes itself.
  onCancel?(): void;
  // Told whenever the form gains or loses unsaved changes.
  onDirtyChange?(dirty: boolean): void;
  // Told the form's values whenever they change, saved or not.
  onValuesChange?(values: ChecklistQuestionForm): void;
  // More of the panel's footer actions, such as Delete.
  panelActions?: ReactNode;
}

// Option keys follow every add, removal and move of an option, which the
// options field does through these mutators alone.
const withOptionKeys =
  (name: 'push' | 'remove' | 'move'): Mutator =>
  (args, state, tools) => {
    const result = arrayMutators[name](args, state, tools);
    if (args[0] === 'options' && getIn(state.formState.values, 'option_keys')) {
      const rest = name === 'push' ? [undefined] : args.slice(1);
      arrayMutators[name](['option_keys', ...rest], state, tools);
    }
    return result;
  };

const mutators = {
  ...arrayMutators,
  push: withOptionKeys('push'),
  remove: withOptionKeys('remove'),
  move: withOptionKeys('move'),
};

/**
 * Tells the page the form's values, after rendering: the page may keep them
 * in state, which React does not allow while another component renders.
 */
const ValuesReporter: FC<{
  values: ChecklistQuestionForm;
  onChange(values: ChecklistQuestionForm): void;
}> = ({ values, onChange }) => {
  // Only new values are told. The page may pass a new function each time it
  // renders, which telling it makes it do.
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    latest.current(values);
  }, [values]);
  return null;
};

export const QuestionForm: FC<QuestionFormProps> = ({
  title,
  initialValues,
  isEdit,
  onSubmit,
  onDone,
  checklist,
  question,
  visibilityQuestions,
  local,
  layout = 'dialog',
  onCancel,
  onDirtyChange,
  onValuesChange,
  panelActions,
}) => {
  const [createAnother, setCreateAnother] = useState(false);
  const lock = useAnsweredLock();

  return (
    <Form
      onSubmit={async (values: ChecklistQuestionForm, form) => {
        if (!(await onSubmit(values))) {
          return;
        }
        if (createAnother) {
          form.restart();
          setCreateAnother(false);
        } else {
          onDone();
        }
      }}
      mutators={mutators}
      initialValues={initialValues}
      // In a panel, new initial values, such as a question's place after a
      // move made while it is open, leave what the user has changed. Not in
      // the dialog: "Create another" restarts the form empty.
      keepDirtyOnReinitialize={layout === 'panel'}
      render={({ handleSubmit, submitting, pristine, invalid, values }) => {
        // A question inside a repeating group triggers no review of its own:
        // its group does. Its conditions are set as any other question's.
        const inGroup = Boolean(values.parent);
        // A title, instructions or section has no answer to guide or review.
        const displayOnly = isDisplayOnlyQuestionType(values.question_type);
        const showUserGuidance =
          !local && !displayOnly && QUESTION_FORM_FLAGS.userGuidance;
        const showTriggers =
          !local && !inGroup && !displayOnly && QUESTION_FORM_FLAGS.triggers;
        const showVisibility = QUESTION_FORM_FLAGS.visibility;
        const tabs = (
          <Tabs mount="visited" defaultValue="general">
            <TabsList className="mb-4">
              <TabsTrigger value="general">{translate('General')}</TabsTrigger>
              {showUserGuidance && (
                <TabsTrigger value="user-guidance">
                  {translate('User guidance')}
                </TabsTrigger>
              )}
              {showVisibility && (
                <TabsTrigger value="visibility">
                  {translate('Visibility')}
                </TabsTrigger>
              )}
              {showTriggers && (
                <TabsTrigger value="triggers">
                  {translate('Triggers')}
                </TabsTrigger>
              )}
            </TabsList>
            <div className="tab-content">
              <TabsContent value="general">
                <QuestionGeneralForm
                  values={values}
                  checklist={checklist}
                  local={local}
                  countLimits={!local}
                  pageLimit={!local}
                  questionUuid={question?.uuid}
                />
              </TabsContent>
              {showUserGuidance && (
                <TabsContent value="user-guidance">
                  <QuestionGuidanceForm values={values} />
                </TabsContent>
              )}
              {showVisibility && (
                <TabsContent value="visibility">
                  <QuestionVisibilityForm
                    checklistUuid={checklist?.uuid}
                    checklistType={checklist?.checklist_type}
                    question={question}
                    // As the save has it: a repeating group is never in
                    // another.
                    parent={
                      values.question_type === 'repeating_group'
                        ? null
                        : values.parent
                    }
                    questions={visibilityQuestions}
                  />
                </TabsContent>
              )}
              {showTriggers && (
                <TabsContent value="triggers">
                  <QuestionReviewTriggersForm />
                </TabsContent>
              )}
            </div>
          </Tabs>
        );
        const submit = (
          <SubmitButton
            disabled={invalid || pristine}
            submitting={submitting}
            label={isEdit ? translate('Save changes') : translate('Confirm')}
            variant="primary"
          />
        );
        return (
          <form
            onSubmit={(event) => {
              // The form can sit inside another form's dialog (the survey
              // wizard), and React bubbles submit through portals to it.
              event.stopPropagation();
              return handleSubmit(event);
            }}
            onKeyDown={
              layout === 'panel'
                ? (event) => {
                    // A select's open menu takes its own Escape first.
                    if (event.key === 'Escape' && !event.defaultPrevented) {
                      event.stopPropagation();
                      onCancel?.();
                    }
                  }
                : undefined
            }
            className={layout === 'panel' ? 'flex min-h-0 flex-col' : undefined}
          >
            {onDirtyChange && (
              <FormSpy
                subscription={{ dirty: true }}
                onChange={({ dirty }) => onDirtyChange(dirty)}
              />
            )}
            {onValuesChange && (
              <ValuesReporter values={values} onChange={onValuesChange} />
            )}
            {layout === 'panel' ? (
              <section
                aria-label={title}
                className="flex min-h-0 flex-1 flex-col"
              >
                <h2
                  tabIndex={-1}
                  className="scroll-mb-48 border-b border-secondary px-6 py-4 text-lg font-semibold"
                >
                  {title}
                </h2>
                {/* The scroll margin keeps a focused field clear of the
                  buttons below, also when they take three lines. */}
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 **:scroll-mb-48">
                  {lock.answers && (
                    <AlertItem
                      type="floating"
                      variant="info"
                      iconSize="sm"
                      className="mb-4"
                      title={translate('People have answered this question')}
                      body={translate(
                        'You can still change its wording and help, rename its options and add new ones. Its answer type, limits, conditions and options stay, and it cannot be deleted.',
                      )}
                    />
                  )}
                  {tabs}
                </div>
                {/* In view while the panel ends below the page's visible
                  area, as StickyActionBar is. The buttons wrap one by one
                  on a phone, or when their labels are long. */}
                <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded-b-xl border-t border-secondary bg-primary px-6 py-4">
                  <div className="me-auto">{panelActions}</div>
                  <BaseButton
                    variant="tertiary"
                    size="lg"
                    label={translate('Cancel')}
                    disabled={submitting}
                    disabledReason={translate('The question is being saved.')}
                    onClick={onCancel}
                  />
                  {submit}
                </div>
              </section>
            ) : (
              <ModalDialog
                title={title}
                bodyClassName="h-[500px] max-h-[500px]"
                footer={
                  <>
                    {!isEdit && (
                      <Checkbox
                        label={translate('Create another')}
                        disabled={submitting}
                        checked={createAnother}
                        onCheckedChange={setCreateAnother}
                        className="me-auto"
                        id="check-another"
                      />
                    )}
                    <CloseDialogButton />
                    {submit}
                  </>
                }
              >
                {tabs}
              </ModalDialog>
            )}
          </form>
        );
      }}
    />
  );
};
