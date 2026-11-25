import { ShieldCheckIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  DrPolicy,
  DrPolicyRequest,
  Infosystem,
  infosystemsDrPolicyUpdate,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { SelectGroup, SubmitButton } from '@/form';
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

interface OwnProps {
  resolve: {
    infosystem: Infosystem;
    policy: DrPolicy;
  };
}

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
      profiles: policy.profiles || [],
      rpo: policy.rpo || '',
      rto: policy.rto || '',
      validate_every: policy.validate_every || '',
      consistency: policy.consistency || 'crash',
      executor: policy.executor || 'builtin',
    }),
    [policy],
  );

  const save = useSavePolicy(infosystem);
  return (
    <Form<PolicyValues>
      onSubmit={async (values) => {
        try {
          await save.mutateAsync(toPolicyRequest(values));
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
                  disabledReason={translate('Change something to save.')}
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
                description={translate(
                  'A recovery goes to the first. Each capability descriptor says what a restore there can honor.',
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
          </ModalDialog>
        </form>
      )}
    />
  );
};
