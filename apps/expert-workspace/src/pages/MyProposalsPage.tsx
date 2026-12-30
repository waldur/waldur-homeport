import { FileTextIcon, ListChecksIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader, QueryState, SectionCard } from 'waldur-layout';
import { groupByCall } from 'waldur-proposals';
import {
  AppLink,
  Badge,
  buttonVariants,
  Card,
  CardContent,
  NoResult,
  TextLink,
} from 'waldur-ui';

import { useMyRolesInEffect } from '../queries';
import { pageHref, proposalHref } from '../router';

/** The roles of a call's group, one entry per proposal. */
const byProposal = <T extends { proposal_uuid: string }>(roles: T[]) => {
  const proposals = new Map<string, T[]>();
  for (const role of roles) {
    proposals.set(role.proposal_uuid, [
      ...(proposals.get(role.proposal_uuid) ?? []),
      role,
    ]);
  }
  return [...proposals.values()];
};

/**
 * The proposals the user's evaluator roles open to them now, by call: a
 * role still waiting for the conflict-of-interest confirmation is on the
 * Tasks page instead, and one with a conflict standing opens nothing.
 */
export const MyProposalsPage = () => {
  const roles = useMyRolesInEffect();
  const groups = groupByCall(roles.data ?? [], (role) => ({
    callUuid: role.call_uuid,
    callName: role.call_name,
  }));
  return (
    <Page>
      <PageHeader
        title={translate('My proposals')}
        description={translate(
          'The proposals your roles open to you, by call.',
        )}
      />
      <QueryState
        // A failed refetch keeps the list it had loaded.
        query={{
          isLoading: roles.isLoading,
          isError: roles.isLoadingError,
          refetch: roles.refetch,
        }}
        errorTitle={translate('Could not load your proposals')}
        isEmpty={!groups.length}
        empty={
          <Card>
            <CardContent>
              <NoResult
                icon={<FileTextIcon weight="bold" size={24} />}
                title={translate('No proposal is open to you')}
                message={translate(
                  'A proposal appears here once you hold a role on it and have confirmed you have no conflict of interest.',
                )}
                actions={
                  <AppLink
                    to={pageHref('tasks')}
                    className={buttonVariants({
                      variant: 'tertiary',
                      size: 'lg',
                    })}
                  >
                    <ListChecksIcon weight="bold" size={16} />
                    {translate('Your tasks')}
                  </AppLink>
                }
              />
            </CardContent>
          </Card>
        }
      >
        {() => (
          <div className="flex flex-col gap-5">
            {groups.map((group) => (
              <SectionCard
                key={group.key}
                title={
                  <span data-testid="proposals-group">{group.callName}</span>
                }
              >
                <ul className="m-0 flex list-none flex-col p-0">
                  {byProposal(group.items).map(([role, ...others]) => (
                    <li
                      key={role.proposal_uuid}
                      className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-3 last:border-b-0"
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <TextLink to={proposalHref(role.proposal_uuid)}>
                          {role.proposal_name}
                        </TextLink>
                        <span className="text-sm text-quaternary">
                          {role.proposal_slug}
                        </span>
                      </div>
                      <span className="flex flex-wrap gap-2">
                        {[role, ...others].map((held) => (
                          <Badge
                            key={held.uuid}
                            variant={held.is_lead ? 'primary' : 'neutral'}
                            shape="pill"
                          >
                            {held.role_name}
                          </Badge>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            ))}
          </div>
        )}
      </QueryState>
    </Page>
  );
};
