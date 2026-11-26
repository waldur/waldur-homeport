import { PlusIcon, ShieldCheckIcon } from '@phosphor-icons/react';
import { FC, ReactNode, useMemo } from 'react';
import {
  DrPolicy,
  DrPolicyRequest,
  Infosystem,
  infosystemsDrPolicyUpdate,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BaseButton,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';
import { Wizard, WizardStepProps } from 'waldur-wizard';

import { NumberGroup, SelectGroup, StringGroup } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { DR_QUERY_KEY, getConsistencyLabel, getExecutorLabel } from './labels';
import {
  DrServicesSummary,
  DurationField,
  formatObjective,
} from './protection';
import { useDrProfiles, useDrStores } from './queries';
import { StoreWizard } from './settings/StoreWizard';
import { TargetWizard } from './settings/TargetWizard';
import {
  RefusalJump,
  StepModal,
  toSubmitErrors,
} from './settings/wizardErrors';

/** The policy as the form edits it: the selects hold uuids. */
interface PolicyValues {
  store: string | null;
  /** Restore targets, in order: a recovery goes to the first. */
  profiles: string[];
  /** "4h", "30m", "2d"; empty for none. */
  rpo: string;
  rto: string;
  /** How often a validation is due, as the objectives. */
  validate_every: string;
  consistency: string;
  executor: string;
}

/** What the wizard edits besides: when backups run and how many are kept. */
interface WizardValues extends PolicyValues {
  /** A cron expression the DR service reads, e.g. every four hours. */
  schedule: string;
  retention_hourly: number | string;
  retention_daily: number | string;
  retention_weekly: number | string;
  retention_monthly: number | string;
}

const RETENTION_KEYS = ['hourly', 'daily', 'weekly', 'monthly'] as const;

/**
 * The body of a policy PUT from the policy, or from the dialog's values:
 * what the dialog edits, as the API takes it. Other fields are left as they
 * are unless given.
 */
export const toPolicyRequest = (policy: {
  [key in keyof PolicyValues]?: PolicyValues[key] | null;
}): DrPolicyRequest => ({
  store: policy.store || null,
  profiles: policy.profiles || [],
  rpo: policy.rpo || null,
  rto: policy.rto || null,
  validate_every: policy.validate_every || null,
  consistency: (policy.consistency || 'crash') as DrPolicy['consistency'],
  executor: (policy.executor || 'builtin') as DrPolicy['executor'],
});

/** Saves the policy as a whole; what shows it is refreshed. */
export const useSavePolicy = (infosystem: Infosystem) =>
  useManagedMutation<unknown, unknown, DrPolicyRequest>({
    mutationFn: (body) =>
      infosystemsDrPolicyUpdate({ path: { uuid: infosystem.uuid }, body }),
    successMessage: translate('The DR policy has been saved.'),
    errorMessage: translate('Unable to save the DR policy.'),
    // The plan, its gaps and the pre-flight report follow the policy.
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
  });

/** The step each refusable field is on. */
const FIELD_STEPS: Record<string, number> = {
  store: 0,
  profiles: 1,
  rpo: 2,
  rto: 2,
  validate_every: 2,
  schedule: 2,
  retention: 2,
  consistency: 3,
  executor: 3,
};

const toWizardValues = (policy: DrPolicy): WizardValues => {
  const retention = (policy.retention || {}) as Record<string, unknown>;
  return {
    store: policy.store || null,
    profiles: policy.profiles || [],
    rpo: policy.rpo || '',
    rto: policy.rto || '',
    validate_every: policy.validate_every || '',
    consistency: policy.consistency || 'crash',
    executor: policy.executor || 'builtin',
    schedule: policy.schedule || '',
    retention_hourly: (retention.hourly as number) ?? '',
    retention_daily: (retention.daily as number) ?? '',
    retention_weekly: (retention.weekly as number) ?? '',
    retention_monthly: (retention.monthly as number) ?? '',
  };
};

/**
 * The PUT body of the wizard: what the old dialog sent for the same
 * values, with the schedule and retention. Retention keys the wizard does
 * not show are kept as they are.
 */
export const toWizardRequest = (
  values: WizardValues,
  policy: DrPolicy,
): DrPolicyRequest => {
  const retention: Record<string, unknown> = {
    ...((policy.retention || {}) as Record<string, unknown>),
  };
  for (const key of RETENTION_KEYS) {
    const value = values[`retention_${key}`];
    if (value === '' || value === null || value === undefined) {
      delete retention[key];
    } else {
      retention[key] = Number(value);
    }
  }
  return {
    ...toPolicyRequest(values),
    schedule: values.schedule || '',
    retention: retention as DrPolicyRequest['retention'],
  };
};

interface PolicyData {
  infosystem: Infosystem;
  policy: DrPolicy;
  canManageTeam: boolean;
  /** Reopens the wizard where it was left, with the values given. */
  reopen(values: WizardValues, step: number): void;
}

const StoreStep: FC<WizardStepProps> = (props) => {
  const { infosystem, reopen } = props.data as PolicyData;
  const { openDialog } = useModal();
  const values = props.values as WizardValues;
  const stores = useDrStores(infosystem.customer);
  return (
    <StepModal {...props}>
      <p className="mb-4 text-sm text-tertiary">
        {translate(
          "A package store is the organization's S3 bucket each backup is written to as a package; a recovery and a validation read it back from there.",
        )}
      </p>
      {stores.data?.length === 0 && (
        <AlertItem
          variant="info"
          className="mb-4"
          title={translate(
            'The organization has no package store yet. Create one to back up this infosystem.',
          )}
        />
      )}
      <SelectGroup
        name="store"
        label={translate('Package store')}
        options={(stores.data || []).map((store) => ({
          value: store.uuid,
          label: `${store.name} (${store.bucket})`,
        }))}
        simpleValue
        isClearable
        isLoading={stores.isLoading}
        placeholder={translate('None')}
      />
      <BaseButton
        variant="tertiary"
        size="sm"
        label={translate('Create store')}
        iconNode={<PlusIcon weight="bold" />}
        onClick={() =>
          openDialog(StoreWizard, {
            resolve: {
              customer: infosystem.customer,
              onDone: (store) =>
                reopen(
                  store ? { ...values, store: store.uuid } : values,
                  props.step,
                ),
            },
            size: 'lg',
          })
        }
      />
    </StepModal>
  );
};

const TargetsStep: FC<WizardStepProps> = (props) => {
  const { infosystem, reopen } = props.data as PolicyData;
  const { openDialog } = useModal();
  const values = props.values as WizardValues;
  const profiles = useDrProfiles(infosystem.customer);
  return (
    <StepModal {...props}>
      <p className="mb-4 text-sm text-tertiary">
        {translate(
          'A recovery and a validation rebuild the system on a restore target. A recovery goes to the first unless another is chosen; each target says what it can reproduce.',
        )}
      </p>
      <SelectGroup
        name="profiles"
        label={translate('Restore targets')}
        options={(profiles.data || []).map((profile) => ({
          value: profile.uuid,
          label: profile.name,
        }))}
        simpleValue
        isMulti
        isClearable
        isLoading={profiles.isLoading}
        placeholder={translate('None')}
        description={translate('In order: the first is used by default.')}
      />
      <BaseButton
        variant="tertiary"
        size="sm"
        label={translate('Create target')}
        iconNode={<PlusIcon weight="bold" />}
        onClick={() =>
          openDialog(TargetWizard, {
            resolve: {
              customer: infosystem.customer,
              onDone: (profile) =>
                reopen(
                  profile
                    ? {
                        ...values,
                        profiles: [...(values.profiles || []), profile.uuid],
                      }
                    : values,
                  props.step,
                ),
            },
            size: 'lg',
          })
        }
      />
    </StepModal>
  );
};

const ObjectivesStep: FC<WizardStepProps> = (props) => (
  <StepModal {...props}>
    <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
      <DurationField
        name="rpo"
        label={translate('Recovery point objective')}
        description={translate(
          'How old the newest backup may be. Empty for none.',
        )}
      />
      <DurationField
        name="rto"
        label={translate('Recovery time objective')}
        description={translate('How long a restore may take. Empty for none.')}
      />
      <StringGroup
        name="schedule"
        label={translate('Backup schedule')}
        placeholder="0 */4 * * *"
        description={translate(
          'When the DR service backs up, as a cron expression. Empty to back up on request only.',
        )}
      />
      <DurationField
        name="validate_every"
        label={translate('Validate every')}
        description={translate(
          'How often the newest package should be restored to a clone and checked. Empty for never.',
        )}
      />
    </div>
    <h3 className="mt-2 mb-1 text-sm font-semibold text-primary">
      {translate('Retention')}
    </h3>
    <p className="mb-3 text-sm text-tertiary">
      {translate(
        'How many packages the DR service keeps of each kind. Empty for its default.',
      )}
    </p>
    <div className="grid grid-cols-2 gap-x-5 md:grid-cols-4">
      <NumberGroup
        name="retention_hourly"
        label={translate('Hourly')}
        min={0}
      />
      <NumberGroup name="retention_daily" label={translate('Daily')} min={0} />
      <NumberGroup
        name="retention_weekly"
        label={translate('Weekly')}
        min={0}
      />
      <NumberGroup
        name="retention_monthly"
        label={translate('Monthly')}
        min={0}
      />
    </div>
  </StepModal>
);

const HowStep: FC<WizardStepProps> = (props) => {
  const { infosystem, policy, canManageTeam } = props.data as PolicyData;
  const values = props.values as WizardValues;
  return (
    <StepModal {...props}>
      <SelectGroup
        name="consistency"
        label={translate('Consistency')}
        options={['crash', 'quiesced'].map((value) => ({
          value,
          label: getConsistencyLabel(value),
        }))}
        simpleValue
        isClearable={false}
        description={
          values.consistency === 'quiesced'
            ? translate(
                'The VMs are powered off while their snapshots are taken: every disk is consistent, at the cost of a short outage. Only the organization turns it on.',
              )
            : translate(
                'Snapshots are taken while the VMs run, as after a power cut: no outage, and applications recover as from a crash.',
              )
        }
      />
      <SelectGroup
        name="executor"
        label={translate('Executor')}
        options={['builtin', 'agent'].map((value) => ({
          value,
          label: getExecutorLabel(value),
        }))}
        simpleValue
        isClearable={false}
        description={
          values.executor === 'agent'
            ? translate(
                "An agent takes the operations and runs them, signed in as a DR service of the infosystem's team. Recoveries and validations need it.",
              )
            : translate(
                'The portal runs the operations itself: it backs up, but cannot recover or validate.',
              )
        }
      />
      {values.executor === 'agent' && (
        <DrServicesSummary
          policy={policy}
          infosystemUuid={infosystem.uuid}
          canManageTeam={canManageTeam}
        />
      )}
    </StepModal>
  );
};

/** A row of the review, marked when the wizard changes it. */
const ReviewRow: FC<{ label: string; value: ReactNode; changed: boolean }> = ({
  label,
  value,
  changed,
}) => (
  <PropertyItem
    label={label}
    value={
      <span className="inline-flex flex-wrap items-center gap-2">
        {value || translate('None')}
        {changed && (
          <Badge variant="warning" size="sm" data-testid="dr-policy-changed">
            {translate('Changed')}
          </Badge>
        )}
      </span>
    }
  />
);

const ReviewStep: FC<WizardStepProps> = (props) => {
  const { infosystem, policy } = props.data as PolicyData;
  const values = props.values as WizardValues;
  const before = useMemo(() => toWizardValues(policy), [policy]);
  const stores = useDrStores(infosystem.customer);
  const profiles = useDrProfiles(infosystem.customer);
  const storeName = (uuid: string | null) =>
    stores.data?.find((store) => store.uuid === uuid)?.name || uuid;
  const profileNames = (uuids: string[]) =>
    (uuids || []).map(
      (uuid) => profiles.data?.find((item) => item.uuid === uuid)?.name || uuid,
    );
  const differs = (...keys: (keyof WizardValues)[]) =>
    !policy.created ||
    keys.some(
      (key) => JSON.stringify(values[key]) !== JSON.stringify(before[key]),
    );
  const retention = RETENTION_KEYS.filter(
    (key) =>
      values[`retention_${key}`] !== '' && values[`retention_${key}`] != null,
  )
    .map((key) => `${key} ${values[`retention_${key}`]}`)
    .join(', ');
  return (
    <StepModal {...props}>
      <RefusalJump props={props} fieldSteps={FIELD_STEPS} />
      <PropertyList variant="summary" data-testid="dr-policy-review">
        <ReviewRow
          label={translate('Package store')}
          value={storeName(values.store)}
          changed={differs('store')}
        />
        <ReviewRow
          label={translate('Restore targets')}
          value={profileNames(values.profiles).join(', ')}
          changed={differs('profiles')}
        />
        <ReviewRow
          label={translate('Recovery point objective')}
          value={formatObjective(values.rpo)}
          changed={differs('rpo')}
        />
        <ReviewRow
          label={translate('Recovery time objective')}
          value={formatObjective(values.rto)}
          changed={differs('rto')}
        />
        <ReviewRow
          label={translate('Backup schedule')}
          value={values.schedule}
          changed={differs('schedule')}
        />
        <ReviewRow
          label={translate('Retention')}
          value={retention}
          changed={differs(
            'retention_hourly',
            'retention_daily',
            'retention_weekly',
            'retention_monthly',
          )}
        />
        <ReviewRow
          label={translate('Validate every')}
          value={values.validate_every}
          changed={differs('validate_every')}
        />
        <ReviewRow
          label={translate('Consistency')}
          value={getConsistencyLabel(values.consistency)}
          changed={differs('consistency')}
        />
        <ReviewRow
          label={translate('Executor')}
          value={getExecutorLabel(values.executor)}
          changed={differs('executor')}
        />
      </PropertyList>
    </StepModal>
  );
};

const getSteps = () => [
  { key: 'store', label: translate('Where backups go'), completed: false },
  { key: 'targets', label: translate('Where to recover'), completed: false },
  { key: 'objectives', label: translate('Objectives'), completed: false },
  { key: 'how', label: translate('How backups are taken'), completed: false },
  { key: 'review', label: translate('Review'), completed: false },
];

const WIZARD_FORMS = [
  StoreStep,
  TargetsStep,
  ObjectivesStep,
  HowStep,
  ReviewStep,
];

/**
 * Sets up how the infosystem is protected, or changes it, step by step:
 * where packages are stored, where a restore goes, the objectives, and how
 * the backups are taken. A store or a target is created on the way, and
 * the wizard comes back with it chosen.
 */
export const DrPolicyDialog: FC<{
  resolve: {
    infosystem: Infosystem;
    policy: DrPolicy;
    canManageTeam?: boolean;
    /** Values to reopen with, after a store or target was created. */
    draft?: WizardValues;
    initialStep?: number;
  };
}> = ({ resolve }) => {
  const {
    infosystem,
    policy,
    canManageTeam = false,
    draft,
    initialStep,
  } = resolve;
  const { openDialog } = useModal();
  const save = useSavePolicy(infosystem);
  const initialValues = useMemo(
    () => draft || toWizardValues(policy),
    [draft, policy],
  );
  const steps = useMemo(getSteps, []);
  const reopen = (values: WizardValues, step: number) =>
    openDialog(DrPolicyDialog, {
      resolve: { ...resolve, draft: values, initialStep: step },
      size: 'lg',
    });
  return (
    <Wizard<WizardValues>
      title={
        policy.created
          ? translate('Edit protection')
          : translate('Set up protection')
      }
      subtitle={infosystem.name}
      steps={steps}
      wizardForms={WIZARD_FORMS}
      initialValues={initialValues}
      initialStep={initialStep}
      data={{ infosystem, policy, canManageTeam, reopen }}
      submitLabel={translate('Save')}
      modalProps={{
        iconNode: <ShieldCheckIcon weight="bold" />,
        iconColor: 'success',
      }}
      onSubmit={async (values) => {
        try {
          await save.mutateAsync(toWizardRequest(values, policy));
        } catch (error) {
          return toSubmitErrors(error, Object.keys(FIELD_STEPS));
        }
      }}
    />
  );
};
