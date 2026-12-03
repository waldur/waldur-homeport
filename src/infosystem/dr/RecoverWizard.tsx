import { SignpostIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import {
  DrPolicy,
  DrRecoveryGap,
  DrRecoveryPlan,
  InfosystemEnvironment,
  infosystemEnvironmentsDrOperation,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BaseButton,
  ProgressStep,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';
import { Wizard, WizardModal, WizardStepProps } from 'waldur-wizard';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { required } from '@/core/validators';
import { SelectGroup } from '@/form';
import { formatJsxTemplate, translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { describeGateRequirement, GateDialog, getGateKindLabel } from './gates';
import { DR_QUERY_KEY } from './labels';
import { getWhoMayAct, PlanEstimate, PlanFindings } from './plan';
import {
  DrPlanGateRow,
  useDrPlan,
  useDrProfiles,
  usePackages,
  useRecoveryPlan,
} from './queries';
import { isBlocked, TargetFit, usePreflight } from './targetFit';

interface RecoverValues {
  revision: string;
  profile: string;
}

interface RecoverData {
  infosystem: InfosystemEnvironment;
  policy?: DrPolicy;
  canManage: boolean;
}

const getGapLabel = (kind: string) =>
  ({
    'secret-without-source': translate('Secret without a custodian'),
    'component-without-checks': translate('Components without checks'),
    'single-point-of-failure': translate('Single point of failure'),
    'no-target-profile': translate('No target profile'),
    'no-package': translate('No package'),
  })[kind] ?? kind;

/**
 * One row for all components without checks: they share the detail, and
 * a row each would bury the other gaps.
 */
export const groupGaps = (gaps: DrRecoveryGap[]): DrRecoveryGap[] => {
  const unchecked = gaps.filter(
    (gap) => gap.kind === 'component-without-checks',
  );
  if (unchecked.length < 2) return [...gaps];
  const rest = gaps.filter((gap) => gap.kind !== 'component-without-checks');
  return [
    ...rest,
    {
      ...unchecked[0],
      subject: unchecked.map((gap) => gap.subject).join(', '),
    },
  ];
};

/** The gaps of the plan, each with where it is fixed. */
const GapList: FC<{
  gaps: DrRecoveryGap[];
  infosystem: InfosystemEnvironment;
  policy?: DrPolicy;
  canManage: boolean;
}> = ({ gaps, infosystem, policy, canManage }) => {
  const { openDialog, closeDialog } = useModal();
  // A fix leaves the wizard: the page it opens is where the gap is fixed.
  const fixOf = (gap: DrRecoveryGap) => {
    switch (gap.kind as string) {
      case 'secret-without-source':
        return canManage ? (
          <BaseButton
            variant="tertiary"
            size="sm"
            label={translate('Add a secret gate')}
            onClick={() =>
              openDialog(GateDialog, {
                resolve: {
                  infosystem,
                  policy,
                  preset: {
                    kind: 'secret',
                    title: gap.subject,
                    position: 'after-restore',
                    secret_names: [gap.subject] as any,
                  },
                },
                size: 'lg',
              })
            }
          />
        ) : null;
      case 'single-point-of-failure':
        return (
          <Link
            state="infosystem.topology"
            params={{ infosystem_uuid: infosystem.uuid }}
            onClick={() => closeDialog()}
            role="link"
          >
            {translate('Open the topology')}
          </Link>
        );
      case 'no-target-profile':
        return (
          <Link
            state="infosystem.dr"
            params={{ infosystem_uuid: infosystem.uuid, tab: 'protection' }}
            onClick={() => closeDialog()}
            role="link"
          >
            {translate('Choose a profile on the Protection tab')}
          </Link>
        );
      case 'no-package':
        return (
          <Link
            state="infosystem.dr"
            params={{ infosystem_uuid: infosystem.uuid, tab: 'operations' }}
            onClick={() => closeDialog()}
            role="link"
          >
            {translate('Back up first')}
          </Link>
        );
      default:
        return null;
    }
  };
  return (
    <div className="flex flex-col gap-2" data-testid="recovery-gaps">
      <h3 className="mb-0 text-sm font-semibold text-primary">
        {translate('Gaps')}
      </h3>
      {gaps.map((gap, index) => (
        <AlertItem
          key={`${gap.kind}-${gap.subject}-${index}`}
          variant={
            gap.kind === 'no-package' || gap.kind === 'no-target-profile'
              ? 'error'
              : 'warning'
          }
          data-testid="recovery-gap"
          data-kind={gap.kind}
          title={
            gap.subject
              ? translate('{kind}: {subject}', {
                  kind: getGapLabel(gap.kind),
                  subject: gap.subject,
                })
              : getGapLabel(gap.kind)
          }
          body={gap.detail}
          actions={fixOf(gap)}
        />
      ))}
    </div>
  );
};

/** The name of the profile chosen, or its uuid until the profiles load. */
const useProfileName = (customerUuid: string, profile: string) => {
  const profiles = useDrProfiles(customerUuid);
  return profiles.data?.find((item) => item.uuid === profile)?.name || profile;
};

/** The plan's target, or a word for it when it names none. */
const targetOf = (plan?: DrRecoveryPlan) =>
  plan?.target || translate('the target');

const PackageStep: FC<WizardStepProps> = (props) => {
  const { infosystem, policy } = props.data as RecoverData;
  const values = props.values as RecoverValues;
  const packages = usePackages(infosystem.uuid);
  const profiles = useDrProfiles(infosystem.customer);
  const plan = useRecoveryPlan(infosystem.uuid, values.profile);
  const revisionOptions = useMemo(() => {
    const options = (packages.data || []).map((item, index) => ({
      value: item.revision,
      label:
        index === 0
          ? translate('{revision} (newest), {created}', {
              revision: item.revision,
              created: formatDateTime(item.created),
            })
          : translate('{revision}, {created}', {
              revision: item.revision,
              created: formatDateTime(item.created),
            }),
    }));
    // The plan's revision is offered before the packages have loaded.
    if (
      values.revision &&
      !options.some((option) => option.value === values.revision)
    ) {
      options.unshift({ value: values.revision, label: values.revision });
    }
    return options;
  }, [packages.data, values.revision]);
  const profileOptions = (policy?.profiles || []).map((uuid) => ({
    value: uuid,
    label: profiles.data?.find((item) => item.uuid === uuid)?.name || uuid,
  }));
  return (
    <WizardModal {...props}>
      <SelectGroup
        name="revision"
        label={translate('Package')}
        options={revisionOptions}
        simpleValue
        isClearable={false}
        required
        validate={required}
        isLoading={packages.isLoading}
        description={translate(
          'The revision the infosystem is restored from: the newest complete package unless you pick an older one.',
        )}
      />
      <SelectGroup
        name="profile"
        label={translate('Target profile')}
        options={profileOptions}
        simpleValue
        isClearable={false}
        required
        validate={required}
        description={translate(
          "One of the DR policy's profiles: where the infosystem comes up.",
        )}
      />
      {plan.isLoading ? (
        <LoadingSpinner />
      ) : plan.data ? (
        <PropertyList variant="summary" data-testid="recover-wizard-target">
          <PropertyItem
            label={translate('Restores onto')}
            value={targetOf(plan.data)}
          />
          <PropertyItem
            label={translate('Planned from')}
            value={
              plan.data.source === 'package'
                ? translate('The newest complete package')
                : translate('The infosystem as it is now')
            }
          />
        </PropertyList>
      ) : null}
    </WizardModal>
  );
};

/** The gates a recovery onto the profile would stop at, in run order. */
const useRunGates = (infosystemUuid: string, profile: string) => {
  const plan = useDrPlan(infosystemUuid, 'recover', profile);
  const gates = useMemo(
    () =>
      (plan.data?.rows || []).filter(
        (row): row is DrPlanGateRow =>
          row.type === 'gate' && row.gate.is_enabled !== false,
      ),
    [plan.data],
  );
  return { plan, gates };
};

const ReviewStep: FC<WizardStepProps> = (props) => {
  const { infosystem, policy, canManage } = props.data as RecoverData;
  const values = props.values as RecoverValues;
  const recoveryPlan = useRecoveryPlan(infosystem.uuid, values.profile);
  const { plan, gates } = useRunGates(infosystem.uuid, values.profile);
  const errors = recoveryPlan.data?.errors || [];
  const gaps = useMemo(
    () => groupGaps(recoveryPlan.data?.gaps || []),
    [recoveryPlan.data],
  );
  const preflight = usePreflight(infosystem.uuid, values.profile);
  const blocked = errors.length > 0;
  // A target that cannot restore part of the system cannot recover it.
  const targetBlocked = isBlocked(preflight.data);
  return (
    <WizardModal
      {...props}
      submitDisabled={
        blocked ||
        targetBlocked ||
        recoveryPlan.isLoading ||
        Boolean(recoveryPlan.error)
      }
      submitTooltip={
        blocked
          ? translate('The plan cannot be worked out: fix its errors first.')
          : targetBlocked
            ? translate(
                'The target cannot restore part of the system: choose another profile, or change what it cannot restore.',
              )
            : undefined
      }
    >
      {recoveryPlan.isLoading || plan.isLoading ? (
        <LoadingSpinner />
      ) : recoveryPlan.error ? (
        <LoadingErred loadData={recoveryPlan.refetch} />
      ) : (
        <div className="flex flex-col gap-4">
          {blocked && (
            <AlertItem
              variant="error"
              data-testid="recover-wizard-errors"
              title={translate('The plan cannot be worked out:')}
              body={errors.join(' ')}
            />
          )}
          {gaps.length > 0 && (
            <GapList
              gaps={gaps}
              infosystem={infosystem}
              policy={policy}
              canManage={canManage}
            />
          )}
          {plan.data && <PlanFindings findings={plan.data.findings} />}
          <TargetFit
            infosystemUuid={infosystem.uuid}
            profile={values.profile}
          />
          <div
            className="flex flex-col gap-2"
            data-testid="recover-wizard-gates"
          >
            <h3 className="mb-0 text-sm font-semibold text-primary">
              {translate('Gates the recovery stops at')}
            </h3>
            {gates.length ? (
              <ul className="mb-0 flex list-none flex-col gap-3 ps-0">
                {gates.map(({ key, gate }) => (
                  <li
                    key={key}
                    className="flex flex-col gap-1"
                    data-testid="recover-wizard-gate"
                  >
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <SignpostIcon
                        weight="bold"
                        className="text-warning"
                        aria-hidden
                      />
                      <span className="font-medium text-primary">
                        {gate.title}
                      </span>
                      <Badge variant="neutral" size="sm">
                        {getGateKindLabel(gate.kind)}
                      </Badge>
                    </span>
                    <span className="text-sm text-tertiary">
                      {gate.kind === 'manual'
                        ? getWhoMayAct(gate)
                        : `${describeGateRequirement(gate)}. ${getWhoMayAct(gate)}`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-0 text-sm text-tertiary">
                {translate(
                  'No gate: the recovery runs to the end without waiting for anyone.',
                )}
              </p>
            )}
          </div>
          {plan.data && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-tertiary">
                {translate('Estimate')}
              </span>
              <PlanEstimate plan={plan.data} />
            </div>
          )}
        </div>
      )}
    </WizardModal>
  );
};

const ConfirmStep: FC<WizardStepProps> = (props) => {
  const { infosystem } = props.data as RecoverData;
  const values = props.values as RecoverValues;
  const recoveryPlan = useRecoveryPlan(infosystem.uuid, values.profile);
  const { plan, gates } = useRunGates(infosystem.uuid, values.profile);
  const profile = useProfileName(infosystem.customer, values.profile);
  return (
    <WizardModal {...props}>
      <div className="flex flex-col gap-4" data-testid="recover-wizard-summary">
        <PropertyList variant="summary">
          <PropertyItem
            label={translate('Infosystem')}
            value={infosystem.name}
          />
          <PropertyItem label={translate('Package')} value={values.revision} />
          <PropertyItem label={translate('Target profile')} value={profile} />
          <PropertyItem
            label={translate('Restores onto')}
            value={targetOf(recoveryPlan.data)}
          />
          <PropertyItem
            label={translate('Gates')}
            value={
              gates.length
                ? gates.map(({ gate }) => gate.title).join(', ')
                : translate('None')
            }
          />
          <PropertyItem
            label={translate('Estimate')}
            value={plan.data ? <PlanEstimate plan={plan.data} /> : null}
          />
        </PropertyList>
        <AlertItem
          variant="warning"
          data-testid="recover-wizard-confirmation"
          title={translate(
            'Recover the infosystem onto {target} from revision {revision}? The recovery stops at each of its gates until it is cleared.',
            {
              target: <b>{targetOf(recoveryPlan.data)}</b>,
              revision: <b>{values.revision}</b>,
            },
            formatJsxTemplate,
          )}
        />
      </div>
    </WizardModal>
  );
};

const getSteps = (): ProgressStep[] => [
  { key: 'package', label: translate('Package & target'), completed: false },
  { key: 'review', label: translate('Plan review'), completed: false },
  { key: 'confirm', label: translate('Confirm'), completed: false },
];

const WIZARD_FORMS = [PackageStep, ReviewStep, ConfirmStep];

/**
 * Recovers the infosystem: the package and target, a review of the plan
 * and its gaps, then the request.
 */
export const RecoverWizard: FC<{
  resolve: RecoverData & { revision?: string | null };
}> = ({ resolve: { infosystem, policy, canManage, revision } }) => {
  const recover = useManagedMutation<unknown, unknown, RecoverValues>({
    mutationFn: (values) =>
      infosystemEnvironmentsDrOperation({
        path: { uuid: infosystem.uuid },
        body: {
          operation: 'recover',
          revision: values.revision,
          profile: values.profile,
        } as any,
      }),
    successMessage: translate('The recovery has been requested.'),
    errorMessage: translate('Unable to start the recovery.'),
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
  });
  const steps = useMemo(getSteps, []);
  const initialValues = useMemo<RecoverValues>(
    () => ({
      revision: revision || '',
      profile: policy?.profiles?.[0] || '',
    }),
    [revision, policy],
  );
  return (
    <Wizard<RecoverValues>
      title={translate('Recover {name}', { name: infosystem.name })}
      steps={steps}
      wizardForms={WIZARD_FORMS}
      initialValues={initialValues}
      data={{ infosystem, policy, canManage }}
      submitLabel={translate('Recover')}
      onSubmit={async (values) => {
        try {
          await recover.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
    />
  );
};
