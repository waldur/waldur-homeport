import { PlusCircleIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  NumberGroup,
  required,
  SelectGroup,
  StringGroup,
  SubmitButton,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  ProficiencyLevelEnum,
  nestedReviewerProfileExpertiseCreate,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { CloseDialogButton, ModalDialog } from 'waldur-ui';

import { reviewerListKey } from './reviewerLists';

const getProficiencyLevelOptions = () => [
  { value: 'expert', label: translate('Expert') },
  { value: 'familiar', label: translate('Familiar') },
  { value: 'basic', label: translate('Basic') },
];

interface ExpertiseFormDialogProps {
  resolve: {
    profile: { uuid: string };
  };
}

export const ExpertiseFormDialog = ({ resolve }: ExpertiseFormDialogProps) => {
  const options = useMemo(getProficiencyLevelOptions, []);
  const initialValues = useMemo(
    () => ({ proficiency_level: options[0] }),
    [options],
  );

  const addExpertiseMutation = useManagedMutation<any, any, any>({
    mutationFn: (formValues) =>
      nestedReviewerProfileExpertiseCreate({
        path: { reviewer_profile_uuid: resolve.profile.uuid },
        body: {
          expertise_keyword: formValues.expertise_keyword,
          proficiency_level: formValues.proficiency_level
            ?.value as ProficiencyLevelEnum,
          years_experience: formValues.years_experience || null,
        },
      }),
    successMessage: translate('Expertise keyword has been added.'),
    errorMessage: translate('Unable to add expertise keyword.'),
    invalidateQueries: [{ queryKey: reviewerListKey('expertise') }],
  });

  return (
    <Form
      initialValues={initialValues}
      onSubmit={(values) => addExpertiseMutation.mutateAsync(values)}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Add expertise keyword')}
            subtitle={translate(
              'Add keywords describing your areas of expertise for proposal matching.',
            )}
            iconNode={<PlusCircleIcon weight="bold" />}
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Add')}
                  variant="primary"
                />
              </>
            }
          >
            <StringGroup
              name="expertise_keyword"
              label={translate('Keyword')}
              description={translate(
                'Enter a keyword or phrase describing your expertise',
              )}
              validate={required}
            />

            <SelectGroup
              name="proficiency_level"
              label={translate('Proficiency level')}
              options={options}
              getOptionLabel={(option) => option.label}
              getOptionValue={(option) => option.value}
              isClearable={false}
            />

            <NumberGroup
              name="years_experience"
              label={translate('Years of experience')}
              min={0}
              max={50}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
