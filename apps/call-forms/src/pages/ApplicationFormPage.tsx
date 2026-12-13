import { ClipboardTextIcon, LockIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader } from 'waldur-layout';
import {
  AppLink,
  BaseButton,
  buttonVariants,
  LoadingSpinner,
  NoResult,
} from 'waldur-ui';

import { FormEditor } from '../components/FormEditor';
import { callFormPickerUrl } from '../links';
import { EditableCall, useHasProposals } from '../queries';

const NoForm = ({ call }: { call: EditableCall }) => {
  const proposals = useHasProposals(call.uuid);
  if (proposals.isLoading) {
    return <LoadingSpinner />;
  }
  const state = {
    icon: <ClipboardTextIcon weight="bold" size={24} />,
    title: translate('This call has no form'),
  };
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
        'Applicants fill in only the built-in parts, such as the project details. You can choose a form in the general configuration of the call.',
      )}
      actions={
        <AppLink
          to={callFormPickerUrl(call.uuid)}
          className={buttonVariants({ variant: 'tertiary', size: 'lg' })}
        >
          {translate('Open call configuration')}
        </AppLink>
      }
    />
  );
};

/** A form the user cannot change here, such as one other calls use too. */
const SharedForm = ({ call }: { call: EditableCall }) => (
  <NoResult
    icon={<LockIcon weight="bold" size={24} />}
    title={translate('This form is shared')}
    message={translate(
      '{form} is also used by other calls or by the whole portal, so a change to it would change their application forms too. Only staff can change it.',
      { form: call.compliance_checklist_name },
    )}
    actions={
      <AppLink
        to={callFormPickerUrl(call.uuid)}
        className={buttonVariants({ variant: 'tertiary', size: 'lg' })}
      >
        {translate('Open call configuration')}
      </AppLink>
    }
  />
);

export const ApplicationFormPage = ({ call }: { call: EditableCall }) => (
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
        builtIns
        readOnly={<SharedForm call={call} />}
      />
    ) : (
      <NoForm call={call} />
    )}
  </Page>
);
