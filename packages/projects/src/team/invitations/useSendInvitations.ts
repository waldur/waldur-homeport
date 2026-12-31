import { useCallback } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  userInvitationsCheckDuplicates,
  userInvitationsCreate,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';

import { ExistingRoleHit, mapExistingRoleResponse } from '../existingRoles';

import { InviteCustomer, InviteFormData, InviteRow } from './inviteTypes';
import { RowVerdict } from './rowVerdicts';

interface DuplicateCheckResult {
  /** (email, role) pairs that already have a pending invitation in the scope. */
  duplicatePairs: RowVerdict[];
  /** Roles the invitees already hold in the scope. */
  existingRoleHits: ExistingRoleHit[];
}

interface SendInvitationsOptions {
  /** What the roles that are neither an organization's nor a project's are
   * held on. */
  scope?: { url: string };
  customer?: InviteCustomer;
  refetch?(): void;
}

/** Checks the rows for people already invited or already in the team, and
 * sends the invitations. */
export const useSendInvitations = ({
  scope,
  customer,
  refetch,
}: SendInvitationsOptions) => {
  const getScopeForRow = useCallback(
    (row: InviteRow) => {
      if (!row?.role_project?.role) return undefined;
      if (row.role_project.role.content_type === 'project') {
        return row.role_project.project?.url;
      }
      if (row.role_project.role.content_type === 'customer') {
        return customer?.url;
      }
      return scope?.url;
    },
    [customer, scope],
  );

  const checkDuplicates = useCallback(
    async (formData: InviteFormData): Promise<DuplicateCheckResult> => {
      const validRows = (formData.rows ?? []).filter(
        (row) => row?.email && row?.role_project?.role,
      );
      if (validRows.length === 0)
        return { duplicatePairs: [], existingRoleHits: [] };

      // The project travels with each scope's answers so a verdict can be
      // matched back to rows still in that project, and dropped from a row
      // that has since moved to another one.
      const byScope = new Map<
        string,
        {
          projectUuid?: string;
          invitations: { email: string; role: string }[];
        }
      >();
      for (const row of validRows) {
        const scopeUrl = getScopeForRow(row);
        if (!scopeUrl) continue;
        const entry = byScope.get(scopeUrl) ?? {
          projectUuid:
            row.role_project.role.content_type === 'project'
              ? row.role_project.project?.uuid
              : undefined,
          invitations: [],
        };
        entry.invitations.push({
          email: row.email,
          role: row.role_project.role.uuid,
        });
        byScope.set(scopeUrl, entry);
      }

      const duplicatePairs: RowVerdict[] = [];
      const existingRoleHits: ExistingRoleHit[] = [];
      await Promise.all(
        Array.from(byScope.entries()).map(
          async ([scopeUrl, { projectUuid, invitations }]) => {
            const response = await userInvitationsCheckDuplicates({
              body: { scope: scopeUrl, invitations },
            });
            const data = response.data;
            if (data?.duplicates?.length) {
              duplicatePairs.push(
                ...data.duplicates.map((d) => ({
                  email: d.email,
                  roleUuid: d.role,
                  projectUuid,
                })),
              );
            }
            existingRoleHits.push(
              ...mapExistingRoleResponse(data?.existing_roles).map((hit) => ({
                ...hit,
                projectUuid,
              })),
            );
          },
        ),
      );
      return { duplicatePairs, existingRoleHits };
    },
    [getScopeForRow],
  );

  const { mutateAsync: createInvitations } = useManagedMutation<
    any[],
    any,
    InviteFormData
  >({
    mutationFn: (formData) => {
      const promises = formData.rows.map((row) =>
        userInvitationsCreate({
          body: {
            role: row.role_project.role.uuid,
            email: row.email,
            // Limits who can accept, so a blank one is left out.
            ...(row.civil_number?.trim() && {
              civil_number: row.civil_number.trim(),
            }),
            extra_invitation_text: formData.extra_invitation_text,
            scope: getScopeForRow(row),
          },
        }),
      );
      return Promise.all(promises);
    },
    successMessage: translate(
      'All invitation emails have been successfully sent.',
    ),
    errorMessage: translate('Unable to send invitations.'),
    refetch,
  });

  return { checkDuplicates, createInvitations };
};
