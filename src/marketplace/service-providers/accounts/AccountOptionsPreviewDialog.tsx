import { FC, useState } from 'react';
import { Form } from 'react-final-form';
import {
  ProviderAccountOptionsRequest,
  AccountOptionsPreview,
  marketplaceServiceProvidersAccountOptionsPreview,
  marketplaceServiceProvidersPartialUpdate,
  ServiceProvider,
} from 'waldur-js-client';

import { AlertItem, BaseButton } from 'waldur-ui';

import { BooleanGroup, SelectGroup, StringGroup, SubmitButton } from '@/form';
import { clearToBlank } from '@/form/utils';
import { translate } from '@/i18n';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useNotify } from '@/store/notify';

import {
  ACCOUNT_SCOPE_OPTIONS,
  USERNAME_GENERATION_POLICY_OPTIONS,
} from '../accountSettings';
import { ProjectGroupsRolloutOrder } from '../project-groups/ProjectGroupsRolloutOrder';

import { AccountOptionsPreviewResult } from './AccountOptionsPreviewResult';
import {
  fetchUsernameConflicts,
  useOpenConflictResolution,
} from './useConflictResolution';

const ACCOUNT_OPTION_KEYS = [
  'account_scope',
  'username_generation_policy',
  'username_anonymized_prefix',
  'homedir_prefix',
  'login_shell',
] as const;

type Values = Partial<Record<(typeof ACCOUNT_OPTION_KEYS)[number], string>> & {
  project_groups_enabled?: boolean;
};

// Every key is sent: an unchanged value merges as a no-op, and an emptied one
// is sent blank, which removes the provider's own setting.
const toChanges = (values: Values): ProviderAccountOptionsRequest =>
  ({
    ...Object.fromEntries(
      ACCOUNT_OPTION_KEYS.map((key) => [key, values[key] ?? '']),
    ),
    project_groups_enabled: Boolean(values.project_groups_enabled),
  }) as ProviderAccountOptionsRequest;

interface AccountOptionsPreviewDialogProps {
  resolve: {
    serviceProvider: ServiceProvider;
    setServiceProvider(data: ServiceProvider): void;
  };
}

/** Edit the provider's account options, see what they do, then apply. */
export const AccountOptionsPreviewDialog: FC<
  AccountOptionsPreviewDialogProps
> = ({ resolve: { serviceProvider, setServiceProvider } }) => {
  const { showErrorResponse } = useNotify();
  const [preview, setPreview] = useState<AccountOptionsPreview>();
  const [previewed, setPreviewed] = useState<string>();
  const [previewing, setPreviewing] = useState(false);
  const openConflictResolution = useOpenConflictResolution();

  const apply = useManagedMutation<any, any, Values>({
    mutationFn: (values) =>
      marketplaceServiceProvidersPartialUpdate({
        path: { uuid: serviceProvider.uuid },
        body: { account_options: toChanges(values) },
      }),
    onSuccess: (response) => setServiceProvider(response.data),
    successMessage: translate('Account settings have been updated.'),
    errorMessage: translate('Unable to update account settings.'),
  });

  const runPreview = async (values: Values) => {
    // A click while a preview is running is ignored rather than disabling the
    // button for a moment.
    if (previewing) {
      return;
    }
    setPreviewing(true);
    try {
      const response = await marketplaceServiceProvidersAccountOptionsPreview({
        path: { uuid: serviceProvider.uuid },
        body: { account_options: toChanges(values) },
      });
      setPreview(response.data);
      setPreviewed(JSON.stringify(toChanges(values)));
    } catch (error) {
      showErrorResponse(error, translate('Unable to preview the change.'));
    } finally {
      setPreviewing(false);
    }
  };

  return (
    <Form<Values>
      onSubmit={(values) => apply.mutateAsync(values)}
      initialValues={serviceProvider.account_options ?? {}}
      render={({ handleSubmit, submitting, values }) => {
        // Applying is offered only for the values the preview was made for.
        const current = previewed === JSON.stringify(toChanges(values));
        // The backend refuses the switch while usernames conflict; resolving
        // them is offered instead, and the switch is applied after.
        const blockedByConflicts =
          current &&
          values.account_scope === 'provider' &&
          serviceProvider.account_options?.account_scope !== 'provider' &&
          (preview?.username_conflicts ?? 0) > 0;
        const resolveConflicts = async () => {
          try {
            const conflicts = await fetchUsernameConflicts(serviceProvider);
            openConflictResolution(serviceProvider, conflicts, () =>
              apply.mutateAsync(values),
            );
          } catch (error) {
            showErrorResponse(
              error,
              translate('Unable to load username conflicts.'),
            );
          }
        };
        return (
          <form onSubmit={handleSubmit}>
            <ModalDialog
              title={translate('Preview changes to account settings')}
              footer={
                <>
                  <BaseButton
                    label={translate('Preview')}
                    variant="tertiary"
                    onClick={() => runPreview(values)}
                  />
                  {blockedByConflicts && (
                    <BaseButton
                      label={translate('Resolve conflicts')}
                      variant="tertiary"
                      onClick={resolveConflicts}
                      data-testid="resolve-conflicts"
                    />
                  )}
                  <SubmitButton
                    disabled={!current || previewing || blockedByConflicts}
                    disabledReason={
                      blockedByConflicts
                        ? translate(
                            'Resolve the username conflicts first: switching to per service provider accounts is refused until then.',
                          )
                        : undefined
                    }
                    submitting={submitting}
                    label={translate('Apply')}
                  />
                </>
              }
            >
              <p className="text-quaternary">
                {translate(
                  'Change the settings and preview what they do before applying them. Nothing is saved until you apply.',
                )}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
                <div>
                  <SelectGroup
                    name="account_scope"
                    label={translate('Account scope')}
                    options={ACCOUNT_SCOPE_OPTIONS}
                    simpleValue
                    isClearable
                    parse={clearToBlank}
                  />
                  <SelectGroup
                    name="username_generation_policy"
                    label={translate('Username generation policy')}
                    options={USERNAME_GENERATION_POLICY_OPTIONS}
                    simpleValue
                    isClearable
                    parse={clearToBlank}
                  />
                  <StringGroup
                    name="username_anonymized_prefix"
                    label={translate('Anonymized username prefix')}
                    required={false}
                  />
                </div>
                <div>
                  <StringGroup
                    name="homedir_prefix"
                    label={translate('Home directory prefix')}
                    required={false}
                  />
                  <StringGroup
                    name="login_shell"
                    label={translate('Login shell')}
                    required={false}
                  />
                </div>
              </div>
              <BooleanGroup
                name="project_groups_enabled"
                label={translate('Create project groups')}
                description={translate(
                  'Give every project with a resource on your offerings one POSIX group, with a GID from the service provider’s POSIX ID pool. Turning it on also creates the groups of projects already using your offerings.',
                )}
              />
              {values.project_groups_enabled &&
                !serviceProvider.account_options?.project_groups_enabled && (
                  <AlertItem
                    variant="info"
                    className="mb-3"
                    title={translate('Before enabling project groups')}
                    body={<ProjectGroupsRolloutOrder />}
                  />
                )}
              {!values.project_groups_enabled &&
                serviceProvider.account_options?.project_groups_enabled && (
                  <AlertItem
                    variant="info"
                    className="mb-3"
                    title={translate('Turning project groups off')}
                    body={translate(
                      'Existing groups stay, with their GIDs and members, and stay listed for your directory. Projects that start using your offerings get no group until you turn it on again.',
                    )}
                  />
                )}
              {preview && !current && (
                <AlertItem
                  variant="info"
                  className="mb-3"
                  title={translate(
                    'The settings changed since the preview. Preview again to apply them.',
                  )}
                />
              )}
              {preview && <AccountOptionsPreviewResult preview={preview} />}
            </ModalDialog>
          </form>
        );
      }}
    />
  );
};
