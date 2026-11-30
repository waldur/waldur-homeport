import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  marketplaceOfferingRolesList,
  marketplaceResourceProjectsAddUser,
  marketplaceResourcesAddUser,
  OfferingRole,
  usersList,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import { useTieredUsersLoader } from '@/customer/team/useTieredUsersLoader';
import {
  SubmitButton,
  SelectGroup,
  AsyncSelectGroup,
  BooleanGroup,
} from '@/form';
import { FormGroup } from '@/form';
import { createLoadOptions } from '@/form/select';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { hasCurrentCustomerPermission } from '@/project/team/utils';
import { useUser } from '@/workspace/hooks';

type Scope = 'resource' | 'resource_project';

interface AddUserResolve {
  scope: Scope;
  scopeUuid: string;
  projectUuid: string;
  customerUuid: string;
  offering: { uuid?: string };
  refetch(): void;
}

export const AddUserDialog: FC<{ resolve: AddUserResolve }> = ({ resolve }) => {
  const targetContentType =
    resolve.scope === 'resource_project' ? 'resource_project' : 'resource';

  const { data: filteredRoles = [], isLoading: rolesLoading } = useQuery({
    queryKey: ['offeringRoles', resolve.offering?.uuid, targetContentType],
    queryFn: async () => {
      if (!resolve.offering?.uuid) return [];
      const response = await marketplaceOfferingRolesList({
        query: {
          offering_uuid: resolve.offering.uuid,
          page_size: 100,
        },
      });
      const all = response.data || [];
      return all.filter(
        (r: any) => !r.content_type || r.content_type === targetContentType,
      );
    },
  });

  const assignMutation = useManagedMutation<any, any, any>({
    mutationFn: (formData) => {
      const apiFn =
        resolve.scope === 'resource_project'
          ? marketplaceResourceProjectsAddUser
          : marketplaceResourcesAddUser;
      return apiFn({
        path: { uuid: resolve.scopeUuid },
        body: {
          user: formData.user.uuid,
          role: formData.role.uuid,
        },
      });
    },
    successMessage: translate('User has been assigned successfully.'),
    errorMessage: translate('Unable to assign user.'),
    refetch: resolve.refetch,
  });

  const currentUser = useUser();
  // The project team is the default pool; organization roles widen it to the
  // organization's users, and staff may search everyone. A resource role does
  // not require a project role, so any of these users can be assigned.
  const projectLoader = useMemo(
    () =>
      createLoadOptions(usersList, 'full_name', {
        project_uuid: resolve.projectUuid,
        field: ['full_name', 'email', 'url', 'uuid'],
        o: ['full_name'],
      }),
    [resolve.projectUuid],
  );
  const loadUsers = useTieredUsersLoader({
    canSeeCustomerUsers: Boolean(
      hasCurrentCustomerPermission(currentUser, { uuid: resolve.customerUuid }),
    ),
    customerUuid: resolve.customerUuid,
    fallbackLoader: projectLoader,
  });

  return (
    <Form
      onSubmit={(values) =>
        assignMutation.mutateAsync(values).catch(() => {
          /* handled */
        })
      }
    >
      {({ handleSubmit, submitting, invalid, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Assign user')}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  label={translate('Assign')}
                  submitting={submitting}
                  disabled={
                    invalid || rolesLoading || filteredRoles.length === 0
                  }
                  variant="primary"
                />
              </>
            }
          >
            <AsyncSelectGroup
              label={translate('User')}
              required
              name="user"
              key={values.showAllUsers ? 'showAllUsers' : 'notShowAllUsers'}
              placeholder={translate('Select user...')}
              loadOptions={(query, prevOptions, page) =>
                loadUsers(
                  query,
                  prevOptions,
                  page,
                  values.showAllUsers || false,
                )
              }
              getOptionLabel={(option) =>
                option.email
                  ? `${option.full_name || option.username} (${option.email})`
                  : option.full_name || option.username
              }
              getOptionValue={({ uuid }) => uuid}
              validate={required}
            />
            {currentUser?.is_staff && (
              <BooleanGroup
                name="showAllUsers"
                label={translate('Show users outside organization')}
              />
            )}
            {filteredRoles.length > 0 ? (
              <SelectGroup
                name="role"
                validate={required}
                options={filteredRoles}
                getOptionValue={(option) => option.uuid}
                getOptionLabel={(option) => option.name}
                // Roles are provider-defined labels whose effect lives in
                // the provider's backend (e.g. a mapped Rancher role);
                // surface the provider's description so the assigner
                // knows what they are granting. Menu only — the closed
                // control shows just the name.
                formatOptionLabel={(option: OfferingRole, { context }) =>
                  context === 'menu' ? (
                    <div>
                      <div>{option.name}</div>
                      {option.description ? (
                        <small className="text-quaternary">
                          {option.description}
                        </small>
                      ) : null}
                    </div>
                  ) : (
                    option.name
                  )
                }
                label={translate('Role')}
                required
              />
            ) : (
              <FormGroup label={translate('Role')} required>
                <p className="text-quaternary mb-0">
                  {resolve.scope === 'resource_project'
                    ? translate(
                        'No roles have been set up for this resource project yet. The service provider needs to add at least one role before users can be assigned.',
                      )
                    : translate(
                        'No roles have been set up for this resource yet. Ask the service provider to add a role, or grant access at the project level on the Resource projects tab.',
                      )}
                </p>
              </FormGroup>
            )}
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
