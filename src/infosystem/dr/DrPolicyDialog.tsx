import { ShieldCheckIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  customersUsersList,
  DrPolicy,
  Infosystem,
  infosystemsDrPolicyUpdate,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
  TextGroup,
} from '@/form';
import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { DR_QUERY_KEY, getConsistencyLabel, getExecutorLabel } from './labels';
import { useDrProfiles, useDrStores } from './queries';

interface NamedUser {
  uuid: string;
  full_name?: string;
}

/** The policy as the form edits it: the selects hold uuids. */
interface PolicyValues {
  store: string | null;
  profile: string | null;
  rpo: string;
  rto: string;
  consistency: string;
  executor: string;
  agent_user: NamedUser | null;
  runbook: string;
}

interface OwnProps {
  resolve: {
    infosystem: Infosystem;
    policy: DrPolicy;
    /** The agent user's name, when the organization's team lists it. */
    agentUserName?: string;
  };
}

/**
 * Sets up how the infosystem is protected, or changes it: where packages
 * are stored, where a restore goes, the objectives, and who runs the
 * operations.
 */
export const DrPolicyDialog: FC<OwnProps> = ({
  resolve: { infosystem, policy, agentUserName },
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
      consistency: policy.consistency || 'crash',
      executor: policy.executor || 'builtin',
      agent_user: policy.agent_user
        ? {
            uuid: policy.agent_user,
            // The API names the user only by uuid; one the organization's
            // team does not list is said to be outside it.
            full_name:
              agentUserName ||
              translate('A user outside the organization team'),
          }
        : null,
      runbook: policy.runbook || '',
    }),
    [policy, agentUserName],
  );
  const loadUsers = useMemo(
    () =>
      createLoadOptions(
        customersUsersList,
        'user_keyword',
        { o: 'concatenated_name' },
        { customer_uuid: infosystem.customer },
      ),
    [infosystem.customer],
  );

  const save = useManagedMutation<unknown, unknown, PolicyValues>({
    mutationFn: (values) =>
      infosystemsDrPolicyUpdate({
        path: { uuid: infosystem.uuid },
        body: {
          store: values.store || null,
          profiles: values.profile ? [values.profile] : [],
          rpo: values.rpo,
          rto: values.rto,
          consistency: values.consistency as DrPolicy['consistency'],
          executor: values.executor as DrPolicy['executor'],
          agent_user:
            values.executor === 'agent' ? values.agent_user?.uuid : null,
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
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, invalid, pristine, values }) => (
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
                  disabled={invalid || (pristine && !isNew)}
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
              <StringGroup
                name="rpo"
                label={translate('Recovery point objective')}
                placeholder="24h"
              />
              <StringGroup
                name="rto"
                label={translate('Recovery time objective')}
                placeholder="8h"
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
                        'An agent signed in as the agent user takes the operations and runs them.',
                      )
                    : translate('The portal runs the operations itself.')
                }
              />
            </div>
            {values.executor === 'agent' && (
              <AsyncSelectGroup
                name="agent_user"
                label={translate('Agent user')}
                loadOptions={loadUsers}
                defaultOptions
                getOptionValue={(option: NamedUser) => option.uuid}
                getOptionLabel={(option: NamedUser) =>
                  option.full_name || option.uuid
                }
                noOptionsMessage={() => translate('No users found')}
                required
                validate={required}
                isClearable={false}
                description={translate(
                  'A user of the organization whose credentials the agent uses.',
                )}
              />
            )}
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
