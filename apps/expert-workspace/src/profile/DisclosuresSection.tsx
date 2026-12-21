import { ShieldWarningIcon } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  BooleanGroup,
  DateGroup,
  required,
  SelectGroup,
  StringGroup,
  SubmitButton,
  TextGroup,
} from 'waldur-form';
import { formatDate, translate } from 'waldur-i18n-runtime';
import {
  CoiDisclosureForm,
  coiDisclosuresCreate,
  coiDisclosuresWithdraw,
} from 'waldur-js-client';
import { QueryState, SectionCard } from 'waldur-layout';
import { useManagedMutation } from 'waldur-shell';
import {
  Badge,
  BaseButton,
  CloseDialogButton,
  ModalDialog,
  NoResult,
  useModal,
} from 'waldur-ui';

import { EXPERT_WORKSPACE_QUERY_KEY, useMyRolesInEffect } from '../queries';

import {
  declaredRelationships,
  defaultScope,
  defaultValidUntil,
  disclosureState,
  describeRelationship,
  disclosureBody,
  DisclosureFormValues,
  GENERAL_SCOPE,
  getCertificationStatement,
} from './disclosures';
import { useMyAvailability } from './queries';

interface CallOption {
  value: string;
  label: string;
}

/** The calls the expert serves, by name: those of their panels' coming
 * cut-offs and of the proposals their roles open. */
const useServedCalls = (): CallOption[] => {
  const availability = useMyAvailability();
  const roles = useMyRolesInEffect();
  return useMemo(() => {
    const calls = new Map<string, string>();
    for (const row of availability.data ?? []) {
      calls.set(row.call_uuid, row.call_name);
    }
    for (const role of roles.data ?? []) {
      calls.set(role.call_uuid, role.call_name);
    }
    return [...calls.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [availability.data, roles.data]);
};

const requiredTrue = (value?: boolean) =>
  value ? undefined : translate('Confirm the statement to file it.');

/**
 * Files a conflict-of-interest disclosure, for one call or in general: a
 * person or organization the expert is related to, another conflict, or
 * nothing, which certifies that they have none. A disclosure is a certified
 * statement: once filed it is not changed, a new one is filed.
 */
const DisclosureFormDialog = ({
  resolve: { profileUuid, calls },
}: {
  resolve: { profileUuid: string; calls: CallOption[] };
}) => {
  const mutation = useManagedMutation<any, any, DisclosureFormValues>({
    mutationFn: (values) =>
      coiDisclosuresCreate({ body: disclosureBody(values) }),
    successMessage: translate('Your disclosure has been filed.'),
    errorMessage: translate('Unable to file the disclosure.'),
    invalidateQueries: [
      { queryKey: [EXPERT_WORKSPACE_QUERY_KEY, 'disclosures', profileUuid] },
    ],
  });
  const scopes = useMemo(
    () => [
      ...calls,
      {
        value: GENERAL_SCOPE,
        label: translate(
          "General (not counted for a call's review requirement)",
        ),
      },
    ],
    [calls],
  );
  const initialValues = useMemo<Partial<DisclosureFormValues>>(
    () => ({
      scope: defaultScope(calls),
      valid_until: defaultValidUntil(),
      certified: false,
    }),
    [calls],
  );
  return (
    <Form<DisclosureFormValues>
      initialValues={initialValues}
      onSubmit={(values) => mutation.mutateAsync(values)}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('File a conflict-of-interest disclosure')}
            subtitle={translate(
              'Name what could bias your evaluation, or leave it empty to certify you have no conflict. A disclosure is not changed once filed: file a new one when your circumstances change.',
            )}
            iconNode={<ShieldWarningIcon weight="bold" />}
            iconColor="warning"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('File disclosure')}
                  variant="primary"
                />
              </>
            }
          >
            <SelectGroup
              name="scope"
              label={translate('For')}
              description={translate(
                'A call that requires a disclosure before review counts only one filed for that call.',
              )}
              required
              validate={required}
              options={scopes}
              simpleValue
              isClearable={false}
            />
            <StringGroup
              name="relationship_name"
              label={translate('Person or organization')}
              description={translate(
                'Someone whose proposals you should not evaluate.',
              )}
            />
            <div className="grid grid-cols-1 gap-x-5 sm:grid-cols-2">
              <StringGroup
                name="relationship_type"
                label={translate('Relationship')}
                placeholder={translate('Co-author, supervisor, relative…')}
              />
              <StringGroup
                name="relationship_organization"
                label={translate('Their organization')}
              />
            </div>
            <TextGroup
              name="other_conflicts_description"
              label={translate('Other conflicts')}
              description={translate(
                'A financial interest or anything else that could bias your evaluation.',
              )}
              rows={3}
            />
            <DateGroup
              name="valid_until"
              label={translate('Valid until')}
              required
              validate={required}
            />
            <BooleanGroup
              name="certified"
              label={getCertificationStatement()}
              validate={requiredTrue}
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};

/**
 * Withdraws a disclosure the expert filed. The API keeps it on record,
 * marked withdrawn; it no longer counts for a call that requires one.
 */
const WithdrawDisclosureButton = ({
  disclosure,
  profileUuid,
}: {
  disclosure: CoiDisclosureForm;
  profileUuid: string;
}) => {
  const scope = disclosure.call_name || translate('General');
  const confirmation = useMemo(
    () => ({
      title: translate('Withdraw disclosure'),
      body: translate(
        'Withdraw your disclosure for {scope}? It stays on record, marked withdrawn. A call that requires a disclosure before review asks you to file a new one.',
        { scope },
      ),
      options: {
        type: 'warning' as const,
        positiveButton: translate('Withdraw'),
      },
    }),
    [scope],
  );
  const queryClient = useQueryClient();
  const queryKey = [EXPERT_WORKSPACE_QUERY_KEY, 'disclosures', profileUuid];
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      coiDisclosuresWithdraw({ path: { uuid: disclosure.uuid } }),
    successMessage: translate('Your disclosure has been withdrawn.'),
    errorMessage: translate('Unable to withdraw the disclosure.'),
    invalidateQueries: [{ queryKey }],
    // A refusal most often means the disclosure was withdrawn elsewhere
    // meanwhile: read the list again so the row says so.
    onError: () => queryClient.invalidateQueries({ queryKey }),
    confirmation,
  });
  return (
    <BaseButton
      size="sm"
      variant="text-secondary"
      label={translate('Withdraw')}
      aria-label={translate('Withdraw disclosure for {scope}', { scope })}
      pending={isPending}
      onClick={() => mutate()}
    />
  );
};

const DisclosureRow = ({
  disclosure,
  profileUuid,
}: {
  disclosure: CoiDisclosureForm;
  profileUuid: string;
}) => {
  const relationships = declaredRelationships(disclosure);
  const state = disclosureState(disclosure);
  return (
    <li
      data-testid="disclosure-row"
      className="flex flex-wrap items-start justify-between gap-3 border-b border-divider py-3 last:border-b-0"
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium text-primary">
          {disclosure.call_name || translate('General')}
        </span>
        {relationships.map((relationship, index) => (
          <span key={index} className="text-sm text-secondary">
            {describeRelationship(relationship)}
          </span>
        ))}
        {disclosure.other_conflicts_description ? (
          <span className="text-sm text-secondary">
            {disclosure.other_conflicts_description}
          </span>
        ) : null}
        {!relationships.length && !disclosure.other_conflicts_description ? (
          <span className="text-sm text-tertiary">
            {translate('No conflict declared')}
          </span>
        ) : null}
        <span className="text-sm text-tertiary">
          {translate('Filed {date}, valid until {until}', {
            date: formatDate(
              disclosure.certification_date || disclosure.created,
            ),
            until: formatDate(disclosure.valid_until),
          })}
        </span>
        {disclosure.withdrawn_at ? (
          <span className="text-sm text-tertiary">
            {translate('Withdrawn {date}', {
              date: formatDate(disclosure.withdrawn_at),
            })}
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Badge
          variant={state === 'current' ? 'success' : 'neutral'}
          shape="pill"
        >
          {
            {
              current: translate('Current'),
              expired: translate('Expired'),
              withdrawn: translate('Withdrawn'),
            }[state]
          }
        </Badge>
        {/* An expired disclosure stays is_current in the API: only an
            unexpired one is offered for withdrawal. */}
        {state === 'current' ? (
          <WithdrawDisclosureButton
            disclosure={disclosure}
            profileUuid={profileUuid}
          />
        ) : null}
      </div>
    </li>
  );
};

/**
 * The conflict-of-interest disclosures the expert has filed
 * (`coi-disclosures/`), a new one, and withdrawing one. The API keeps a
 * filed disclosure as it is: it is not changed or deleted, a withdrawn one
 * stays on record marked withdrawn.
 */
export const DisclosuresSection = ({
  profileUuid,
  disclosures,
}: {
  profileUuid: string;
  disclosures: {
    data?: CoiDisclosureForm[];
    isLoading: boolean;
    isLoadingError: boolean;
    refetch: () => unknown;
  };
}) => {
  const { openDialog } = useModal();
  const calls = useServedCalls();
  const rows = disclosures.data ?? [];
  return (
    <SectionCard
      id="conflicts"
      title={translate('Conflict-of-interest disclosures')}
      description={translate(
        'People and organizations whose proposals you should not evaluate, for every call or one.',
      )}
      actions={
        <BaseButton
          size="sm"
          variant="secondary"
          label={translate('File a disclosure')}
          iconNode={<ShieldWarningIcon weight="bold" />}
          onClick={() =>
            openDialog(DisclosureFormDialog, {
              resolve: { profileUuid, calls },
              size: 'lg',
            })
          }
        />
      }
    >
      <QueryState
        query={{
          isLoading: disclosures.isLoading,
          isError: disclosures.isLoadingError,
          refetch: disclosures.refetch,
        }}
        errorTitle={translate('Could not load your disclosures')}
        isEmpty={!rows.length}
        empty={
          <NoResult
            icon={<ShieldWarningIcon weight="bold" size={24} />}
            title={translate('No disclosure filed')}
            message={translate(
              'A call that requires a disclosure before review asks for one filed for that call, even when you have no conflict.',
            )}
            noAction
          />
        }
      >
        {() => (
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((disclosure) => (
              <DisclosureRow
                key={disclosure.uuid}
                disclosure={disclosure}
                profileUuid={profileUuid}
              />
            ))}
          </ul>
        )}
      </QueryState>
    </SectionCard>
  );
};
