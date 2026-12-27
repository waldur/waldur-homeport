import { translate } from 'waldur-i18n-runtime';
import {
  ProtectedCall,
  WorkflowChanges,
  WorkflowDescription,
} from 'waldur-js-client';
import { Page, PageHeader, QueryState, SectionCard } from 'waldur-layout';
import {
  diffSummary,
  getCallReadOnlyReason,
  hasChanges,
  hasNewerTemplate,
  SaveAsTemplateDialog,
  splitTemplateChanges,
  TemplateUpdateNotice,
  useCallWorkflowDescription,
  useTemplateWorkflowDescription,
  WorkflowDiffView,
} from 'waldur-proposals';
import { BaseButton, PropertyItem, PropertyList, useModal } from 'waldur-ui';

import { ApplyTemplateDialog } from '../components/ApplyTemplateDialog';
import {
  EditableCall,
  isArchived,
  useCall,
  useIsStaff,
  useTemplateDiff,
} from '../queries';

/** Staff only: a template carries the call's forms, which publishing it
 * shows to every call manager. */
const SaveAsTemplateButton = ({ call }: { call: ProtectedCall }) => {
  const isStaff = useIsStaff();
  const { openDialog } = useModal();
  return (
    <BaseButton
      variant="tertiary"
      label={translate('Save as template')}
      disabled={!isStaff}
      disabledReason={translate(
        "Only staff save call templates: a template carries the call's forms, which publishing it shows to every call manager.",
      )}
      onClick={() => openDialog(SaveAsTemplateDialog, { resolve: { call } })}
    />
  );
};

/** A call whose template was deleted since still has the version it got. */
const hasTemplate = (call: ProtectedCall) => call.template_version != null;

const StartedFrom = ({ call }: { call: ProtectedCall }) => (
  <SectionCard
    title={translate('Started from')}
    actions={<SaveAsTemplateButton call={call} />}
  >
    {hasTemplate(call) ? (
      <>
        <TemplateUpdateNotice call={call} />
        <PropertyList>
          <PropertyItem
            label={translate('Template')}
            value={call.template_name ?? translate('Deleted since')}
          />
          <PropertyItem
            label={translate('Version')}
            value={call.template_version}
          />
        </PropertyList>
      </>
    ) : (
      <p className="mb-0 text-tertiary">
        {translate('This call was not started from a template.')}
      </p>
    )}
  </SectionCard>
);

const ChangesPart = ({
  title,
  same,
  changes,
  table,
  before,
  after,
}: {
  title: string;
  /** What to say when nothing in this part differs. */
  same: string;
  changes: WorkflowChanges;
  table: string;
  before?: WorkflowDescription;
  after?: WorkflowDescription;
}) => (
  <section aria-label={title}>
    <h4 className="mb-1 text-base font-semibold">{title}</h4>
    <p className="mb-2 text-sm text-tertiary">
      {hasChanges(changes) ? diffSummary(changes) : same}
    </p>
    {hasChanges(changes) && (
      <WorkflowDiffView
        changes={changes}
        table={table}
        before={before}
        after={after}
      />
    )}
  </section>
);

/** What the call changed from the template, its workflow apart from its
 * settings: applying a template replaces only the first. */
const Changes = ({ call }: { call: ProtectedCall }) => {
  const diff = useTemplateDiff(call.uuid, true);
  // The template's description is that of the call's version only while the
  // template has not changed since.
  const { data: before } = useTemplateWorkflowDescription(
    hasNewerTemplate(call) ? undefined : (call.template_uuid ?? undefined),
  );
  const { data: after } = useCallWorkflowDescription(call.uuid);
  return (
    <SectionCard
      title={translate('Changes from the template')}
      description={translate(
        'Behavior changes alter what happens to proposals, cosmetic ones only what people read.',
      )}
    >
      <QueryState
        query={diff}
        errorTitle={translate('Could not compare the call with its template')}
      >
        {() => {
          const { workflow, settings } = splitTemplateChanges(
            diff.data.changes,
          );
          return hasChanges(workflow) || hasChanges(settings) ? (
            <div className="flex flex-col gap-6">
              <ChangesPart
                title={translate('Workflow')}
                same={translate(
                  'The steps, evaluator roles and step forms match the template.',
                )}
                changes={workflow}
                table="TemplateWorkflowDiff"
                before={before}
                after={after}
              />
              <ChangesPart
                title={translate('Call settings')}
                same={translate("The call's settings match the template.")}
                changes={settings}
                table="TemplateSettingsDiff"
              />
            </div>
          ) : (
            <p className="mb-0 text-tertiary">
              {translate('This call matches the template.')}
            </p>
          );
        }}
      </QueryState>
    </SectionCard>
  );
};

const StartAgain = ({ call }: { call: ProtectedCall }) => {
  const { openDialog } = useModal();
  const refusal = isArchived(call)
    ? getCallReadOnlyReason(call)
    : call.has_proposals
      ? translate(
          'This call has proposals, so its workflow can only be changed step by step.',
        )
      : undefined;
  return (
    <SectionCard
      title={translate('Start the workflow again from a template')}
      actions={
        <BaseButton
          variant="tertiary"
          label={translate('Choose a template')}
          disabled={Boolean(refusal)}
          disabledReason={refusal}
          onClick={() =>
            openDialog(ApplyTemplateDialog, { resolve: { call }, size: 'lg' })
          }
        />
      }
    >
      <p className="mb-0 text-tertiary">
        {refusal ??
          translate(
            "Replaces the call's evaluator roles, its steps with their notification rules and email wording, and its step forms with a template's. Its settings, rounds and application form stay. Possible until the call has its first proposal.",
          )}
      </p>
    </SectionCard>
  );
};

/**
 * The call template a call's workflow comes from: what the call changed
 * since, saving the call as a template, and starting again from one.
 */
export const CallTemplatePage = ({ call }: { call: EditableCall }) => {
  const full = useCall(call.uuid);
  return (
    <Page>
      <PageHeader
        title={translate('Call template')}
        description={translate(
          'Which template the call {call} started from, and what it has changed since.',
          { call: call.name },
        )}
      />
      <QueryState
        query={full}
        errorTitle={translate('Could not load the call')}
      >
        {() => (
          <>
            <StartedFrom call={full.data} />
            {hasTemplate(full.data) && <Changes call={full.data} />}
            <StartAgain call={full.data} />
          </>
        )}
      </QueryState>
    </Page>
  );
};
