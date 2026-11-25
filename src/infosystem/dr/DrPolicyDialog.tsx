import { ShieldCheckIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  DrPolicy,
  Infosystem,
  infosystemsDrPolicyUpdate,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { SelectGroup, SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { DR_QUERY_KEY, getConsistencyLabel, getExecutorLabel } from './labels';
import { DurationField } from './protection';
import { useDrProfiles, useDrStores } from './queries';

/** The policy as the form edits it: the selects hold uuids. */
interface PolicyValues {
  store: string | null;
  profile: string | null;
  /** "4h", "30m", "2d"; empty for none. */
  rpo: string;
  rto: string;
  /** How often a validation is due, as the objectives. */
  validate_every: string;
  consistency: string;
  executor: string;
  runbook: string;
}

interface OwnProps {
  resolve: {
    infosystem: Infosystem;
    policy: DrPolicy;
  };
}

/** The first message of a field's refusal, as the API words it. */
const firstMessage = (value: unknown) =>
  Array.isArray(value) ? value[0] : value || undefined;

/**
 * Sets up how the infosystem is protected, or changes it: where packages
 * are stored, where a restore goes, the objectives, and who runs the
 * operations. An agent runs them as a DR service of the infosystem's team.
 */
export const DrPolicyDialog: FC<OwnProps> = ({
  resolve: { infosystem, policy },
}) => {
  const stores = useDrStores(infosystem.customer);
  const profiles = useDrProfiles(infosystem.customer);
  const isNew = !policy.created;
  const initialValues = useMemo<PolicyValues>(
    () => ({
      store: policy.store || null,
      profile: policy.profiles?.[0] || null,
      rpo: policy.rpo || '',
      rto: policy.rto || '',
      validate_every: policy.validate_every || '',
      consistency: policy.consistency || 'crash',
      executor: policy.executor || 'builtin',
      runbook: policy.runbook || '',
    }),
    [policy],
  );

  const save = useManagedMutation<unknown, unknown, PolicyValues>({
    mutationFn: (values) =>
      infosystemsDrPolicyUpdate({
        path: { uuid: infosystem.uuid },
        body: {
          store: values.store || null,
          profiles: values.profile ? [values.profile] : [],
          rpo: values.rpo || null,
          rto: values.rto || null,
          validate_every: values.validate_every || null,
          consistency: values.consistency as DrPolicy['consistency'],
          executor: values.executor as DrPolicy['executor'],
          runbook: values.runbook,
        },
      }),
    successMessage: translate('The DR policy has been saved.'),
    errorMessage: translate('Unable to save the DR policy.'),
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
  });

  return (
    <Form<PolicyValues>
      onSubmit={async (values) => {
        try {
          await save.mutateAsync(values);
        } catch (error) {
          // Reported by useManagedMutation; a refused objective is said on
          // its field too.
          const body = (getErrorBody(error) || {}) as Record<string, unknown>;
          return {
            rpo: firstMessage(body.rpo),
            rto: firstMessage(body.rto),
            validate_every: firstMessage(body.validate_every),
          };
        }
      }}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, pristine, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              isNew
                ? translate('Set up protection')
                : translate('Edit protection')
            }
            subtitle={
              <ScopeSubtitle
                label={translate('Infosystem')}
                name={infosystem.name}
              />
            }
            iconNode={<ShieldCheckIcon weight="bold" />}
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={pristine && !isNew}
                  label={translate('Save')}
                  variant="primary"
                />
              </>
            }
          >
            {stores.data?.length === 0 && (
              <AlertItem
                variant="info"
                className="mb-4"
                title={translate(
                  'The organization has no package store yet. Add one to back up this infosystem.',
                )}
              />
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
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
              <SelectGroup
                name="profile"
                label={translate('Restore target')}
                options={(profiles.data || []).map((profile) => ({
                  value: profile.uuid,
                  label: profile.name,
                }))}
                simpleValue
                isClearable
                isLoading={profiles.isLoading}
                placeholder={translate('None')}
                description={translate(
                  'Its capability descriptor says what a restore there can honor.',
                )}
              />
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
                description={translate(
                  'How long a restore may take. Empty for none.',
                )}
              />
              <DurationField
                name="validate_every"
                label={translate('Validate every')}
                description={translate(
                  'How often the newest package should be restored to a clone and checked. Empty for never.',
                )}
              />
              <SelectGroup
                name="consistency"
                label={translate('Consistency')}
                options={['crash', 'quiesced'].map((value) => ({
                  value,
                  label: getConsistencyLabel(value),
                }))}
                simpleValue
                isClearable={false}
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
                        "An agent takes the operations and runs them, signed in as a DR service of the infosystem's team.",
                      )
                    : translate('The portal runs the operations itself.')
                }
              />
            </div>
            <TextGroup
              name="runbook"
              label={translate('Runbook')}
              description={translate(
                'Shown to the operator when a restore waits for a manual step.',
              )}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
