import { useQueryClient } from '@tanstack/react-query';
import { FC } from 'react';
import { Form } from 'react-final-form';

import { AlertItem, BaseButton } from 'waldur-ui';

import { ENV } from '@/core/config';
import { SubmitButton, BooleanGroup, NumberGroup } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

interface AutoApprovalRuleValues {
  enabled: boolean;
  monthly_cost_limit?: string;
}

interface AutoApprovalRuleBody {
  enabled: boolean;
  monthly_cost_limit: string;
}

interface ExistingRule {
  enabled?: boolean;
  monthly_cost_limit: string;
}

export interface OrderAutoApprovalRuleDialogProps {
  resolve: {
    rule: ExistingRule | null;
    /** What the switch does, for this scope. */
    description: string;
    /** Staff saving a rule on a scope they hold no approval right on. */
    showStaffWarning: boolean;
    save: (body: AutoApprovalRuleBody) => Promise<unknown>;
    remove: () => Promise<unknown>;
    /** Queries to refresh after a save or removal. */
    queryKeys: unknown[][];
  };
}

const validateLimit = (
  value: string | undefined,
  allValues: AutoApprovalRuleValues,
): string | undefined => {
  if (!allValues.enabled) return undefined;
  if (value == null || value === '') return translate('Required');
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0)
    return translate('Must be greater than zero');
  return undefined;
};

/** Create, edit or remove an order auto-approval rule of any scope. */
export const OrderAutoApprovalRuleDialog: FC<
  OrderAutoApprovalRuleDialogProps
> = ({ resolve }) => {
  const { rule, description, showStaffWarning, save, remove, queryKeys } =
    resolve;
  const queryClient = useQueryClient();

  const invalidate = () =>
    Promise.all(
      queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );

  const upsertMutation = useManagedMutation<any, any, AutoApprovalRuleValues>({
    mutationFn: (values) =>
      save({
        enabled: values.enabled,
        monthly_cost_limit: values.monthly_cost_limit ?? '0',
      }),
    successMessage: translate('Order auto-approval has been saved.'),
    errorMessage: translate('Unable to save order auto-approval settings.'),
    onSuccess: () => invalidate(),
  });

  const destroyMutation = useManagedMutation<any, any, void>({
    mutationFn: () => remove(),
    successMessage: translate('Order auto-approval has been removed.'),
    errorMessage: translate('Unable to remove order auto-approval settings.'),
    onSuccess: () => invalidate(),
  });

  const initialValues: AutoApprovalRuleValues = {
    enabled: rule ? rule.enabled !== false : true,
    monthly_cost_limit: rule?.monthly_cost_limit
      ? String(parseFloat(rule.monthly_cost_limit))
      : undefined,
  };

  return (
    <Form<AutoApprovalRuleValues>
      initialValues={initialValues}
      onSubmit={(values) => upsertMutation.mutateAsync(values)}
      render={({ handleSubmit, submitting, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Order auto-approval')}
            footer={
              <>
                {rule ? (
                  <BaseButton
                    pending={destroyMutation.isPending}
                    onClick={() => destroyMutation.mutate()}
                    label={translate('Remove rule')}
                    variant="danger"
                    className="me-auto"
                    size="lg"
                  />
                ) : null}
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting || upsertMutation.isPending}
                  label={translate('Save')}
                  variant="primary"
                />
              </>
            }
          >
            {showStaffWarning && (
              <AlertItem
                type="floating"
                variant="warning"
                title={translate('Warning')}
                body={translate(
                  "You don't hold order-approval permission on this scope. Saving this rule will let orders be auto-approved without further review.",
                )}
              />
            )}

            <BooleanGroup
              name="enabled"
              label={translate('Enable auto-approval')}
              description={description}
            />

            <NumberGroup
              name="monthly_cost_limit"
              unit={ENV.plugins.WALDUR_CORE.CURRENCY_NAME}
              min={0}
              step="0.01"
              validate={validateLimit}
              disabled={!values.enabled}
              label={translate('Monthly cost limit')}
              required
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
