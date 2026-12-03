import { PencilSimpleIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import {
  CustomerOrderAutoApproval,
  Project,
  ProjectOrderAutoApproval as Rule,
} from 'waldur-js-client';

import {
  Badge,
  BaseButton,
  PropertyCard,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { ENV } from '@/core/config';
import { formatDateTime } from '@/core/dateUtils';
import { defaultCurrency } from '@/core/formatCurrency';
import { lazyComponent } from '@/core/lazyComponent';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import {
  useCustomerRule,
  useProjectRule,
} from '@/marketplace/order-auto-approval/useEffectiveAutoApprovalRule';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import { hasConsumerPermission } from '@/permissions/hasPermission';
import { renderFieldOrDash } from '@/table/utils';
import { useUser } from '@/workspace/hooks';

const ProjectOrderAutoApprovalEditDialog = lazyComponent(() =>
  import('./ProjectOrderAutoApprovalEditDialog').then((module) => ({
    default: module.ProjectOrderAutoApprovalEditDialog,
  })),
);

const formatLimit = (rule?: Rule | CustomerOrderAutoApproval | null) =>
  rule
    ? `${defaultCurrency(parseFloat(rule.monthly_cost_limit))} / ${translate('month')}`
    : null;

interface ProjectOrderAutoApprovalProps {
  project: Project;
}

export const ProjectOrderAutoApproval: FC<ProjectOrderAutoApprovalProps> = ({
  project,
}) => {
  const user = useUser();
  const { openDialog } = useModal();

  const { data, isLoading, error, refetch } = useProjectRule(project?.uuid);
  // Without a rule of its own, the project follows its organization's.
  const { data: organizationRule, isLoading: isOrganizationRuleLoading } =
    useCustomerRule(data === null ? project?.customer_uuid : undefined);

  const canManage = useMemo(() => {
    if (project?.is_removed) return false;
    return (
      user.is_staff ||
      hasConsumerPermission(user, {
        permission: PermissionEnum.APPROVE_ORDER,
        projectId: project?.uuid,
        customerId: project?.customer_uuid,
      })
    );
  }, [user, project]);

  const openEditor = () =>
    openDialog(ProjectOrderAutoApprovalEditDialog, {
      resolve: { project, rule: data },
    });

  if (isLoading || isOrganizationRuleLoading) return <LoadingSpinner />;
  if (error) return <LoadingErred loadData={refetch} />;

  const rule = data;
  const enabled = !!rule?.enabled;
  const inherited =
    !rule && organizationRule && organizationRule.enabled !== false
      ? organizationRule
      : null;

  const rows = [
    {
      key: 'status',
      label: translate('Status'),
      value: inherited ? (
        <Badge variant="success" tone="outline">
          {translate("Organization's rule applies")}
        </Badge>
      ) : !rule ? (
        <Badge variant="neutral" tone="outline">
          {translate('Not configured')}
        </Badge>
      ) : enabled ? (
        <Badge variant="success" tone="outline">
          {translate('Enabled')}
        </Badge>
      ) : (
        <Badge variant="neutral" tone="outline">
          {translate('Disabled')}
        </Badge>
      ),
    },
    {
      key: 'monthly_cost_limit',
      label: translate('Monthly cost limit ({currency})', {
        currency: ENV.plugins.WALDUR_CORE.CURRENCY_NAME,
      }),
      value: renderFieldOrDash(formatLimit(rule ?? inherited)),
    },
    inherited && {
      key: 'inherited',
      label: translate('Set by'),
      value: translate(
        'The organization. A project rule replaces it; a disabled project rule turns auto-approval off in this project.',
      ),
    },
    {
      key: 'terminations',
      label: translate('Terminations'),
      value: translate(
        'Always auto-approved while a rule is enabled, whatever its limit: a termination counts as costing nothing.',
      ),
    },
    {
      key: 'predictability',
      label: translate('Predictability'),
      value: translate(
        'Only orders for plans without usage-based components are eligible.',
      ),
    },
    {
      key: 'created_by',
      label: translate('Configured by'),
      value: renderFieldOrDash(
        rule?.created_by_full_name || rule?.created_by_username,
      ),
    },
    {
      key: 'created',
      label: translate('Configured at'),
      value: renderFieldOrDash(rule?.created && formatDateTime(rule.created)),
    },
  ].filter(Boolean);

  return (
    <PropertyCard
      bordered
      title={translate('Order auto-approval')}
      actions={
        canManage ? (
          <BaseButton
            label={
              rule
                ? translate('Edit')
                : inherited
                  ? translate('Set a project rule')
                  : translate('Configure')
            }
            iconNode={<PencilSimpleIcon weight="bold" />}
            onClick={openEditor}
            variant="tertiary"
            size="lg"
          />
        ) : undefined
      }
    >
      <PropertyList>
        {rows.map((row) => (
          <PropertyItem key={row.key} label={row.label} value={row.value} />
        ))}
      </PropertyList>
    </PropertyCard>
  );
};
