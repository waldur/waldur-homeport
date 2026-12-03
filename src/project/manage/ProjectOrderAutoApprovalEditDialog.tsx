import { FC } from 'react';
import {
  Project,
  ProjectOrderAutoApproval as Rule,
  marketplaceProjectOrderAutoApprovalsCreate,
  marketplaceProjectOrderAutoApprovalsDestroy,
  marketplaceProjectOrderAutoApprovalsPartialUpdate,
} from 'waldur-js-client';

import { translate } from '@/i18n';
import { OrderAutoApprovalRuleDialog } from '@/marketplace/order-auto-approval/OrderAutoApprovalRuleDialog';
import { projectRuleQueryKey } from '@/marketplace/order-auto-approval/useEffectiveAutoApprovalRule';
import { PermissionEnum } from '@/permissions/enums';
import { hasConsumerPermission } from '@/permissions/hasPermission';
import { useUser } from '@/workspace/hooks';

interface EditDialogProps {
  resolve: {
    project: Project;
    rule: Rule | null;
  };
}

export const ProjectOrderAutoApprovalEditDialog: FC<EditDialogProps> = ({
  resolve,
}) => {
  const { project, rule } = resolve;
  const user = useUser();

  const hasScopedPermission = hasConsumerPermission(user, {
    permission: PermissionEnum.APPROVE_ORDER,
    projectId: project.uuid,
    customerId: project.customer_uuid,
  });

  return (
    <OrderAutoApprovalRuleDialog
      resolve={{
        rule,
        description: translate(
          "When enabled, qualifying orders below the monthly cost limit are auto-approved on the consumer side. Only plans without usage-based components qualify. A project rule replaces the organization's: turned off, it stops auto-approval in this project. Terminations are always auto-approved while the rule is enabled, whatever the limit.",
        ),
        showStaffWarning: user.is_staff && !hasScopedPermission,
        save: (body) =>
          rule
            ? marketplaceProjectOrderAutoApprovalsPartialUpdate({
                path: { uuid: rule.uuid },
                body,
              })
            : marketplaceProjectOrderAutoApprovalsCreate({
                body: { ...body, project: project.url },
              }),
        remove: () =>
          marketplaceProjectOrderAutoApprovalsDestroy({
            path: { uuid: rule!.uuid },
          }),
        queryKeys: [projectRuleQueryKey(project.uuid)],
      }}
    />
  );
};
