import { ClipboardTextIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader } from 'waldur-layout';
import {
  AppLink,
  BaseButton,
  buttonVariants,
  LoadingSpinner,
  NoResult,
  PropertyCard,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { callFormPickerUrl } from '../links';
import { EditableCall, useCallForm, useHasProposals } from '../queries';

/** The name comes with the call; only the number of questions is fetched. */
const FormSummary = ({ call }: { call: EditableCall }) => {
  const form = useCallForm(call);
  return (
    <PropertyCard title={translate('Form')} bordered>
      <PropertyList>
        <PropertyItem
          label={translate('Name')}
          value={call.compliance_checklist_name}
        />
        <PropertyItem
          label={translate('Number of questions')}
          value={
            form.isLoading ? (
              <LoadingSpinner />
            ) : form.isLoadingError ? (
              translate('Could not be loaded')
            ) : (
              form.data?.questions_count
            )
          }
          actions={
            form.isLoadingError ? (
              <BaseButton
                variant="text-primary"
                size="sm"
                label={translate('Try again')}
                onClick={() => form.refetch()}
              />
            ) : undefined
          }
        />
      </PropertyList>
    </PropertyCard>
  );
};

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

export const ApplicationFormPage = ({ call }: { call: EditableCall }) => (
  <Page>
    <PageHeader
      title={translate('Application form')}
      description={
        call.compliance_checklist
          ? translate(
              'The questions applicants answer when they apply to {call}.',
              { call: call.name },
            )
          : undefined
      }
    />
    {call.compliance_checklist ? (
      <FormSummary call={call} />
    ) : (
      <NoForm call={call} />
    )}
  </Page>
);
