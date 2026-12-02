import { FC } from 'react';
import {
  Customer,
  CustomerOrderAutoApproval as Rule,
  marketplaceCustomerOrderAutoApprovalsCreate,
  marketplaceCustomerOrderAutoApprovalsDestroy,
  marketplaceCustomerOrderAutoApprovalsPartialUpdate,
} from 'waldur-js-client';

import { translate } from '@/i18n';
import { OrderAutoApprovalRuleDialog } from '@/marketplace/order-auto-approval/OrderAutoApprovalRuleDialog';
import { customerRuleQueryKey } from '@/marketplace/order-auto-approval/useEffectiveAutoApprovalRule';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { useUser } from '@/workspace/hooks';

interface EditDialogProps {
  resolve: {
    customer: Pick<Customer, 'uuid' | 'url'>;
    rule: Rule | null;
  };
}

export const CustomerOrderAutoApprovalEditDialog: FC<EditDialogProps> = ({
  resolve,
}) => {
  const { customer, rule } = resolve;
  const user = useUser();

  const hasScopedPermission = hasPermission(user, {
    permission: PermissionEnum.APPROVE_ORDER,
    customerId: customer.uuid,
  });

  return (
    <OrderAutoApprovalRuleDialog
      resolve={{
        rule,
        description: translate(
          "When enabled, qualifying orders below the monthly cost limit are auto-approved on the consumer side in every project of the organization that has no rule of its own. Only plans without usage-based components qualify. A project's own rule replaces this one. Terminations are always auto-approved while the rule is enabled, whatever the limit, in every project it applies to.",
        ),
        showStaffWarning: user.is_staff && !hasScopedPermission,
        save: (body) =>
          rule
            ? marketplaceCustomerOrderAutoApprovalsPartialUpdate({
                path: { uuid: rule.uuid },
                body,
              })
            : marketplaceCustomerOrderAutoApprovalsCreate({
                body: { ...body, customer: customer.url },
              }),
        remove: () =>
          marketplaceCustomerOrderAutoApprovalsDestroy({
            path: { uuid: rule!.uuid },
          }),
        queryKeys: [customerRuleQueryKey(customer.uuid)],
      }}
    />
  );
};
