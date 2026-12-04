import {
  ArrowsClockwiseIcon,
  ArrowSquareOutIcon,
  EyeIcon,
  PlusCircleIcon,
} from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  marketplaceResourceApiKeysRotate,
  Project,
  ResourceApiKeyStatus,
} from 'waldur-js-client';
import { Page } from 'waldur-layout';
import { useManagedMutation } from 'waldur-shell';
import {
  ActionsDropdown,
  CellHint,
  Column,
  renderFieldOrDash,
  Table,
  useRowsTable,
} from 'waldur-table';
import { AlertItem, BaseButton, MenuActionItem, TabNav } from 'waldur-ui';

import {
  KeyStateBadge,
  keyStateNote,
  LimitInline,
  ProjectPageHeader,
  useLimitsText,
} from '../components';
import { IssueKeyDialog } from '../IssueKeyDialog';
import { portalResourceUrl } from '../links';
import { ServicesState } from '../PageStatus';
import {
  canManageKeys,
  canRotate,
  Grants,
  revealBlockedReason,
} from '../permissions';
import { useGrants } from '../queries';
import { RevealKeyDialog } from '../RevealKeyDialog';
import { sectionHref } from '../router';
import { ALL_MODELS, headlineLimit, keyName } from '../services';
import { useInferenceData } from '../useInferenceData';

type Scope = 'mine' | 'all';

const modelsText = (key: ResourceApiKeyStatus) => {
  const models = key.effective_models ?? key.allowed_models ?? [];
  if (models.includes(ALL_MODELS)) return translate('All models');
  if (!models.length) return translate('No models');
  return models.join(', ');
};

// Each cell reads as one line, as provider-calls' tables: what people scan
// for has its own column, the rest sits behind an info icon.
const useColumns = (showAssignee: boolean): Column<ResourceApiKeyStatus>[] => {
  const limitsText = useLimitsText();
  return useMemo(
    () => [
      {
        title: translate('Key'),
        render: ({ row }) => <>{renderFieldOrDash(keyName(row))}</>,
      },
      {
        title: translate('Service'),
        render: ({ row }) => <>{renderFieldOrDash(row.offering_name)}</>,
      },
      ...(showAssignee
        ? [
            {
              title: translate('Assigned to'),
              render: ({ row }: { row: ResourceApiKeyStatus }) => (
                <>{row.user_full_name || translate('Shared')}</>
              ),
            },
          ]
        : []),
      {
        title: translate('Models'),
        render: ({ row }) => (
          <span className="block max-w-60 truncate" title={modelsText(row)}>
            {modelsText(row)}
          </span>
        ),
      },
      {
        title: translate('Spending limit'),
        render: ({ row }) => {
          const limit = headlineLimit(row.spending_limit_status);
          if (!limit) return <>{translate('No limit')}</>;
          return (
            <CellHint
              hint={
                row.spending_limit_status.length > 1
                  ? limitsText(row.spending_limit_status)
                  : undefined
              }
            >
              <LimitInline status={limit} />
            </CellHint>
          );
        },
      },
      {
        title: translate('Status'),
        render: ({ row }) => (
          <CellHint hint={keyStateNote(row)}>
            <KeyStateBadge keyStatus={row} />
          </CellHint>
        ),
      },
    ],
    [showAssignee, limitsText],
  );
};

/** A key's menu: reveal and replace where the user may, then the portal. */
const KeyActions = ({
  row,
  project,
  grants,
  onReveal,
}: {
  row: ResourceApiKeyStatus;
  project: Project;
  grants?: Grants;
  onReveal: (key: ResourceApiKeyStatus) => void;
}) => {
  const rotate = useManagedMutation({
    mutationFn: () =>
      marketplaceResourceApiKeysRotate({ path: { uuid: row.uuid } }),
    confirmation: {
      title: translate('Replace {name}?', { name: keyName(row) ?? '' }),
      body: translate(
        'The service issues a new value and the current one stops working. Anything using it needs the new value.',
      ),
      options: { positiveButton: translate('Replace key') },
    },
    successMessage: translate('Replacement requested'),
    successDescription: translate('Reveal the key again once it is active.'),
    errorMessage: translate('Could not replace the key.'),
    closeModal: false,
  });
  const blocked = revealBlockedReason(row, grants, project);
  // The assignee's key or a shared one: offering a reveal only to be told
  // "assigned to someone else" is noise.
  const mayAskToReveal = !row.user_uuid || row.user_uuid === grants?.userUuid;
  return (
    <ActionsDropdown row={row}>
      {mayAskToReveal ? (
        <MenuActionItem
          label={translate('Reveal key')}
          iconNode={<EyeIcon weight="bold" />}
          action={() => onReveal(row)}
          disabled={!!blocked}
          tooltip={blocked}
        />
      ) : null}
      {canRotate(row, grants, project) ? (
        <MenuActionItem
          label={translate('Replace the key')}
          iconNode={<ArrowsClockwiseIcon weight="bold" />}
          action={() => rotate.mutate(undefined)}
        />
      ) : null}
      <MenuActionItem
        label={translate('Open the service in the full portal')}
        iconNode={<ArrowSquareOutIcon weight="bold" />}
        action={() => window.open(portalResourceUrl(row.resource_uuid))}
      />
    </ActionsDropdown>
  );
};

export const KeysPage = ({ project }: { project: Project }) => {
  const data = useInferenceData(project);
  const grants = useGrants();
  const [scope, setScope] = useState<Scope>('mine');
  const [issuing, setIssuing] = useState(false);
  const [revealing, setRevealing] = useState<ResourceApiKeyStatus | null>(null);
  const mayIssue = canManageKeys(grants.data, project);
  const pausedMine = data.myKeys.filter(
    (key) => key.state === 'Paused' && key.paused_by_limit,
  );
  const rows = scope === 'mine' ? data.myKeys : data.keys;
  const tableProps = useRowsTable(
    `ai-inference-keys-${project.uuid}`,
    rows,
    `${scope}-${rows.map((key) => `${key.uuid}:${key.state}:${key.modified}`).join()}`,
  );
  const columns = useColumns(scope === 'all');
  const rowActions = useMemo(
    () =>
      ({ row }: { row: ResourceApiKeyStatus }) => (
        <KeyActions
          row={row}
          project={project}
          grants={grants.data}
          onReveal={setRevealing}
        />
      ),
    [project, grants.data],
  );
  // Only active services take a key.
  const activeServices = data.services.filter(
    (service) => service.resource.state === 'OK',
  );

  return (
    <Page>
      <ProjectPageHeader
        project={project}
        title={translate('API keys')}
        description={
          mayIssue
            ? translate(
                'Each key has its own models and spending limits; reaching a limit pauses that key alone.',
              )
            : translate(
                'Each key has its own models and spending limits; reaching a limit pauses that key alone. A project manager issues keys and sets both.',
              )
        }
        actions={
          mayIssue && activeServices.length ? (
            <BaseButton
              variant="primary"
              size="lg"
              iconNode={<PlusCircleIcon weight="bold" />}
              label={translate('Issue a key')}
              onClick={() => setIssuing(true)}
            />
          ) : null
        }
      />
      <IssueKeyDialog
        open={issuing}
        project={project}
        services={activeServices}
        onClose={() => setIssuing(false)}
      />
      <RevealKeyDialog
        apiKey={revealing}
        endpoint={
          data.services.find(
            (service) => service.resource.uuid === revealing?.resource_uuid,
          )?.endpoint
        }
        onClose={() => setRevealing(null)}
      />
      <ServicesState data={data} addHref={sectionHref(project.uuid, 'add')}>
        {() => (
          <section className="flex flex-col gap-6">
            {/* A paused key is the one thing here that needs doing something
              about: say which, until when, and who can raise its limit. */}
            {pausedMine.length ? (
              <AlertItem
                type="floating"
                variant="warning"
                title={
                  pausedMine.length === 1
                    ? translate(
                        '{name} is paused: it reached a spending limit',
                        {
                          name: keyName(pausedMine[0]) ?? '',
                        },
                      )
                    : translate('{count} of your keys are paused at a limit', {
                        count: pausedMine.length,
                      })
                }
                body={translate(
                  'A paused key resumes by itself when its limit resets. A project manager can raise the limit if it cannot wait.',
                )}
              />
            ) : null}
            <Table
              {...tableProps}
              // The portal's table tabs (TableNav: waldur-ui's TabNav with
              // counts), as in its role hygiene table: the user's own keys,
              // or every key in the project.
              nav={
                <TabNav
                  activeKey={scope}
                  className="min-w-0 grow pt-3"
                  scrollable
                  bordered={false}
                  items={[
                    {
                      key: 'mine',
                      title: translate('Mine'),
                      count: data.myKeys.length,
                      onClick: () => setScope('mine'),
                    },
                    {
                      key: 'all',
                      title: translate('Everyone’s'),
                      count: data.keys.length,
                      onClick: () => setScope('all'),
                    },
                  ]}
                />
              }
              toggleColumnPin={undefined}
              columns={columns}
              rowActions={rowActions}
              // The table writes "No {verboseName} found" and lowercases it.
              verboseName={translate('keys')}
              // An empty list here is not a failed search: nothing to retry.
              placeholderHasRetry={false}
              fullWidth
              hideTitle
              hasActionBar={false}
              minHeight="auto"
              // A project's keys are a short list: all of them, no pager.
              hasPagination={false}
              emptyMessage={
                scope === 'mine'
                  ? translate(
                      'You have no key in this project. A project manager can issue you one.',
                    )
                  : translate('No keys in this project yet.')
              }
            />
          </section>
        )}
      </ServicesState>
    </Page>
  );
};
