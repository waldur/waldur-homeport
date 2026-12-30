import { PencilSimpleIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { Form } from 'react-final-form';
import {
  NumberGroup,
  required,
  StringGroup,
  SubmitButton,
  TextGroup,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  nestedReviewerProfilePublicationsCreate,
  nestedReviewerProfilePublicationsPartialUpdate,
  ReviewerPublication,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { CloseDialogButton, ModalDialog } from 'waldur-ui';

import { reviewerListKey } from './reviewerLists';

interface PublicationFormDialogProps {
  resolve: {
    profile: { uuid: string };
    /** The publication to edit; a new one without it. */
    publication?: ReviewerPublication;
  };
}

export const PublicationFormDialog = ({
  resolve,
}: PublicationFormDialogProps) => {
  const isEdit = Boolean(resolve.publication);
  const currentYear = new Date().getFullYear();

  const initialValues = isEdit
    ? {
        title: resolve.publication.title,
        doi: resolve.publication.doi,
        venue: resolve.publication.venue,
        publication_year: resolve.publication.publication_year,
        abstract: resolve.publication.abstract,
      }
    : {
        publication_year: currentYear,
      };

  const publicationMutation = useManagedMutation<any, any, any>({
    mutationFn: (formValues) => {
      const body = {
        title: formValues.title,
        doi: formValues.doi || null,
        publication_year: formValues.publication_year,
        venue: formValues.venue,
        // Blank string, not undefined: an undefined value is dropped from the
        // JSON body, so clearing the abstract would silently keep the old text.
        abstract: formValues.abstract || '',
      };
      if (isEdit) {
        return nestedReviewerProfilePublicationsPartialUpdate({
          path: {
            reviewer_profile_uuid: resolve.profile.uuid,
            uuid: resolve.publication.uuid,
          },
          body,
        });
      } else {
        return nestedReviewerProfilePublicationsCreate({
          path: { reviewer_profile_uuid: resolve.profile.uuid },
          body,
        });
      }
    },
    successMessage: isEdit
      ? translate('Publication has been updated.')
      : translate('Publication has been added.'),
    errorMessage: isEdit
      ? translate('Unable to update publication.')
      : translate('Unable to add publication.'),
    invalidateQueries: [{ queryKey: reviewerListKey('publications') }],
  });

  return (
    <Form
      initialValues={initialValues}
      onSubmit={(values) => publicationMutation.mutateAsync(values)}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              isEdit
                ? translate('Edit publication')
                : translate('Add publication')
            }
            subtitle={translate(
              'Add publications for co-authorship conflict detection and expertise matching.',
            )}
            iconNode={
              isEdit ? (
                <PencilSimpleIcon weight="bold" />
              ) : (
                <PlusCircleIcon weight="bold" />
              )
            }
            iconColor={isEdit ? 'warning' : 'success'}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={isEdit ? translate('Update') : translate('Add')}
                  variant="primary"
                />
              </>
            }
          >
            <StringGroup
              name="title"
              label={translate('Title')}
              validate={required}
            />

            <StringGroup
              name="doi"
              label={translate('DOI')}
              description={translate(
                'Digital Object Identifier (e.g., 10.1000/xyz123)',
              )}
            />

            <StringGroup
              name="venue"
              label={translate('Venue')}
              description={translate('Journal or conference name')}
              validate={required}
            />

            <NumberGroup
              name="publication_year"
              label={translate('Publication year')}
              validate={required}
              min={1900}
              max={currentYear + 1}
            />

            <TextGroup
              name="abstract"
              label={translate('Abstract')}
              description={translate(
                'Optional abstract for text-based expertise matching',
              )}
              rows={4}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
