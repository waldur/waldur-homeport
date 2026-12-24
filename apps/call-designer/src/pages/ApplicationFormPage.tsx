import {
  ClipboardTextIcon,
  CopySimpleIcon,
  LockIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader } from 'waldur-layout';
import {
  BaseButton,
  Card,
  CardContent,
  LoadingSpinner,
  NoResult,
} from 'waldur-ui';

import { ArchivedForm } from '../components/ArchivedForm';
import { FormEditor } from '../components/FormEditor';
import { NewFormDialog, useStartForm } from '../components/NewFormDialog';
import { SaveAsTemplateButton } from '../components/TemplateDialogs';
import { PreviewFormButton } from '../components/WholePreview';
import { EditableCall, isArchived, useHasProposals } from '../queries';

const NoForm = ({ call }: { call: EditableCall }) => {
  const proposals = useHasProposals(call.uuid);
  const state = {
    icon: <ClipboardTextIcon weight="bold" size={24} />,
    title: translate('This call has no form'),
  };
  if (isArchived(call)) {
    return (
      <NoResult
        {...state}
        message={translate(
          'Applicants filled in only the built-in parts, such as the project details. The call is archived, so it can no longer get a form.',
        )}
        noAction
      />
    );
  }
  if (proposals.isLoading) {
    return <LoadingSpinner />;
  }
  if (proposals.isLoadingError) {
    return (
      <NoResult
        {...state}
        message={translate(
          'Applicants fill in only the built-in parts, such as the project details. Whether a form can still be chosen could not be checked.',
        )}
        actions={
          <BaseButton
            variant="tertiary"
            size="lg"
            label={translate('Try again')}
            onClick={() => proposals.refetch()}
          />
        }
      />
    );
  }
  if (proposals.data) {
    return (
      <NoResult
        {...state}
        message={translate(
          'Applicants fill in only the built-in parts, such as the project details. A form can no longer be chosen, because the call already has proposals.',
        )}
        noAction
      />
    );
  }
  return (
    <NoResult
      {...state}
      message={translate(
        'Applicants fill in only the built-in parts, such as the project details. Start a form of the call’s own from a template, from another call or blank.',
      )}
      actions={<NewFormButton call={call} variant="primary" />}
    />
  );
};

/** Opens the New form dialog. */
const NewFormButton = ({
  call,
  label,
  variant = 'tertiary',
}: {
  call: EditableCall;
  label?: string;
  variant?: 'primary' | 'secondary' | 'tertiary';
}) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <BaseButton
        variant={variant}
        size="lg"
        label={label ?? translate('New form')}
        iconNode={<PlusIcon weight="bold" />}
        onClick={() => setOpen(true)}
      />
      <NewFormDialog call={call} open={open} onClose={() => setOpen(false)} />
    </>
  );
};

/** Gives the call its own copy of the shared form it uses. */
const OwnCopyButton = ({
  call,
  variant = 'primary',
}: {
  call: EditableCall;
  variant?: 'primary' | 'secondary' | 'tertiary';
}) => {
  const { start, isPending } = useStartForm(call);
  return (
    <BaseButton
      variant={variant}
      size="lg"
      label={translate('Make a copy')}
      iconNode={<CopySimpleIcon weight="bold" />}
      pending={isPending}
      onClick={() =>
        start({
          source: 'template',
          checklist: call.compliance_checklist,
          name: call.compliance_checklist_name,
        })
      }
    />
  );
};

/**
 * Starting or replacing the form, while the call has no proposals: once it
 * has, its form can no longer change.
 */
const FormActions = ({ call }: { call: EditableCall }) => {
  const proposals = useHasProposals(call.uuid);
  if (proposals.data !== false) {
    return null;
  }
  return (
    <>
      {call.compliance_checklist_shared && (
        <OwnCopyButton call={call} variant="secondary" />
      )}
      <NewFormButton call={call} label={translate('Replace form')} />
    </>
  );
};

/** A form the user cannot change here, such as one other calls use too. */
const SharedForm = ({ call }: { call: EditableCall }) => {
  const proposals = useHasProposals(call.uuid);
  const canChange = proposals.data === false;
  return (
    <NoResult
      icon={<LockIcon weight="bold" size={24} />}
      title={translate('This form is shared')}
      message={
        canChange
          ? translate(
              '{form} is also used by other calls or by the whole portal, so only staff can change it. Make a copy of your own to edit it here; the other calls keep the original.',
              { form: call.compliance_checklist_name },
            )
          : translate(
              '{form} is also used by other calls or by the whole portal, so only staff can change it. The call already has proposals, so it can no longer switch to a copy of its own.',
              { form: call.compliance_checklist_name },
            )
      }
      actions={
        <div className="flex flex-wrap justify-center gap-3">
          {canChange && (
            <>
              <OwnCopyButton call={call} />
              <NewFormButton
                call={call}
                label={translate('Start another form')}
              />
            </>
          )}
          <PreviewFormButton
            callUuid={call.uuid}
            formUuid={call.compliance_checklist}
            application
          />
        </div>
      }
    />
  );
};

export const ApplicationFormPage = ({
  call,
  questionUuid,
}: {
  call: EditableCall;
  /** The question of the form to open it on. */
  questionUuid?: string;
}) => (
  <Page>
    <PageHeader
      title={translate('Application form')}
      description={
        call.compliance_checklist
          ? translate(
              'The questions applicants answer when they apply to {call}, between the parts every application has.',
              { call: call.name },
            )
          : undefined
      }
    />
    {call.compliance_checklist ? (
      <FormEditor
        callUuid={call.uuid}
        formUuid={call.compliance_checklist}
        questionUuid={questionUuid}
        builtIns
        editable={!isArchived(call)}
        actions={
          <>
            <SaveAsTemplateButton
              call={call}
              type="proposal_compliance"
              formUuid={call.compliance_checklist}
              formName={call.compliance_checklist_name}
            />
            <FormActions call={call} />
          </>
        }
        readOnly={
          isArchived(call) ? (
            <ArchivedForm
              callUuid={call.uuid}
              formUuid={call.compliance_checklist}
              application
            />
          ) : (
            <SharedForm call={call} />
          )
        }
      />
    ) : (
      <Card>
        <CardContent>
          <NoForm call={call} />
        </CardContent>
      </Card>
    )}
  </Page>
);
