import { PencilSimpleIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Customer } from 'waldur-js-client';

import {
  Badge,
  BaseButton,
  PropertyCard,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { ENV } from '@/core/config';
import { lazyComponent } from '@/core/lazyComponent';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useCustomerRule } from '@/marketplace/order-auto-approval/useEffectiveAutoApprovalRule';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { propVal } from '@/property/propertyFields';
import { useCustomer, useUser } from '@/workspace/hooks';

const CustomerOrderAutoApprovalEditDialog = lazyComponent(() =>
  import('./CustomerOrderAutoApprovalEditDialog').then((module) => ({
    default: module.CustomerOrderAutoApprovalEditDialog,
  })),
);

/** The organization's order auto-approval rule, on its Edit page. */
export const CustomerOrderAutoApproval: FC = () => {
  const customer: Customer = useCustomer();
  const user = useUser();
  const { openDialog } = useModal();
  const {
    data: rule,
    isLoading,
    error,
    refetch,
  } = useCustomerRule(customer?.uuid);

  const canManage =
    user.is_staff ||
    hasPermission(user, {
      permission: PermissionEnum.APPROVE_ORDER,
      customerId: customer?.uuid,
    });

  if (isLoading) return <LoadingSpinner />;
  if (error) return <LoadingErred loadData={refetch} />;

  const openEditor = () =>
    openDialog(CustomerOrderAutoApprovalEditDialog, {
      resolve: { customer, rule: rule ?? null },
    });

  return (
    <PropertyCard
      bordered
      title={translate('Order auto-approval')}
      actions={
        canManage ? (
          <BaseButton
            label={rule ? translate('Edit') : translate('Configure')}
            iconNode={<PencilSimpleIcon weight="bold" />}
            onClick={openEditor}
            variant="tertiary"
            size="lg"
          />
        ) : undefined
      }
    >
      <PropertyList>
        <PropertyItem
          label={translate('Status')}
          value={
            !rule ? (
              <Badge variant="neutral" tone="outline">
                {translate('Not configured')}
              </Badge>
            ) : rule.enabled !== false ? (
              <Badge variant="success" tone="outline">
                {translate('Enabled')}
              </Badge>
            ) : (
              <Badge variant="neutral" tone="outline">
                {translate('Disabled')}
              </Badge>
            )
          }
        />
        <PropertyItem
          label={translate('Monthly cost limit ({currency})', {
            currency: ENV.plugins.WALDUR_CORE.CURRENCY_NAME,
          })}
          value={propVal.currency(rule?.monthly_cost_limit)}
        />
        <PropertyItem
          label={translate('Applies to')}
          value={translate(
            "Every project of the organization without its own rule. A project's rule, enabled or not, replaces this one.",
          )}
        />
        <PropertyItem
          label={translate('Terminations')}
          value={translate(
            'Always auto-approved while a rule is enabled, whatever its limit: a termination counts as costing nothing. With this rule, that holds in every project without its own rule.',
          )}
        />
        <PropertyItem
          label={translate('Predictability')}
          value={translate(
            'Only orders for plans without usage-based components are eligible.',
          )}
        />
        <PropertyItem
          label={translate('Configured by')}
          value={propVal.user(
            rule
              ? {
                  full_name: rule.created_by_full_name,
                  username: rule.created_by_username,
                }
              : null,
          )}
        />
        <PropertyItem
          label={translate('Configured at')}
          value={propVal.date(rule?.created, { precision: 'datetime' })}
        />
      </PropertyList>
    </PropertyCard>
  );
};
