import { CheckCircleIcon } from '@phosphor-icons/react';
import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { Form, useFormState } from 'react-final-form';
import {
  customersMembershipReview,
  CustomerMembershipReview,
  CustomerMembershipReviewRequest,
} from 'waldur-js-client';

import { PropertyCard, Tooltip } from 'waldur-ui';

import { BooleanGroup } from '@/form';
import { SubmitButton } from '@/form/SubmitButton';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useCustomer, useSetCustomer, useUser } from '@/workspace/hooks';
import { checkIsOwnerOrStaff } from '@/workspace/selectors';

const FORM_ID = 'membership-review-config-form';

type MembershipReviewConfig = CustomerMembershipReviewRequest;

interface FormState {
  submitting: boolean;
  pristine: boolean;
}

const FormStateNotifier: FC<{ onChange: (state: FormState) => void }> = ({
  onChange,
}) => {
  const { submitting, pristine } = useFormState({
    subscription: { submitting: true, pristine: true },
  });
  useEffect(() => {
    onChange({ submitting, pristine });
  }, [submitting, pristine, onChange]);
  return null;
};

/** Organization → Edit → Membership review, laid out as Project digest. */
export const MembershipReviewConfigPage: FC = () => {
  const customer = useCustomer();
  const user = useUser();
  const setCurrentCustomer = useSetCustomer();
  // Support users read the setting; owners and staff change it.
  const canEdit = checkIsOwnerOrStaff(customer, user);
  const [formState, setFormState] = useState<FormState>({
    submitting: false,
    pristine: true,
  });
  const handleFormState = useCallback(setFormState, []);

  const initialValues = useMemo<MembershipReviewConfig>(
    () => ({
      membership_review_enabled: Boolean(customer?.membership_review_enabled),
      membership_review_popup: customer?.membership_review_popup ?? true,
      membership_review_emails: Boolean(customer?.membership_review_emails),
    }),
    [customer],
  );

  const mutation = useManagedMutation<unknown, unknown, MembershipReviewConfig>(
    {
      mutationFn: (values) =>
        customersMembershipReview({
          path: { uuid: customer.uuid },
          body: values,
        }),
      // Without it the tab shows the old values until a reload.
      onSuccess: (response: { data: CustomerMembershipReview }) =>
        setCurrentCustomer({ ...customer, ...response.data }),
      successMessage: translate('Membership review settings updated.'),
      errorMessage: translate('Unable to update membership review settings.'),
      closeModal: false,
    },
  );

  return (
    <PropertyCard
      bordered
      title={translate('Membership review')}
      description={translate(
        'Every quarter, the people who may remove members of a project confirm who still belongs to it.',
      )}
      className="mb-4"
      actions={
        canEdit ? (
          <Tooltip
            label={
              formState.pristine ? translate('No changes to save') : undefined
            }
          >
            <SubmitButton
              submitting={formState.submitting}
              disabled={formState.pristine}
              form={FORM_ID}
              label={translate('Save')}
              iconNode={<CheckCircleIcon weight="bold" />}
              iconOnLeft
            />
          </Tooltip>
        ) : undefined
      }
    >
      <Form
        onSubmit={(values: MembershipReviewConfig) =>
          mutation.mutateAsync(values)
        }
        initialValues={initialValues}
        render={({ handleSubmit, values }) => (
          <form id={FORM_ID} onSubmit={handleSubmit} className="pt-4">
            <FormStateNotifier onChange={handleFormState} />
            <BooleanGroup
              name="membership_review_enabled"
              label={translate('Review project members every quarter')}
              description={translate(
                'Applies to every project of this organization.',
              )}
              readOnly={!canEdit}
            />
            {values.membership_review_enabled && (
              <BooleanGroup
                name="membership_review_popup"
                label={translate('Show the review as a pop-up')}
                description={translate(
                  'Once per session, when a reviewer opens the project. The project bar and Pending tasks show it either way.',
                )}
                readOnly={!canEdit}
              />
            )}
            {values.membership_review_enabled && (
              <BooleanGroup
                name="membership_review_emails"
                label={translate('Email people about their reviews')}
                description={translate(
                  'When a review is due and when it is overdue. Reviews always appear in Pending confirmations and on the project.',
                )}
                readOnly={!canEdit}
              />
            )}
          </form>
        )}
      />
    </PropertyCard>
  );
};
