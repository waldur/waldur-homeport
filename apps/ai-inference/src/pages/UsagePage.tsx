import { GaugeIcon, KeyIcon, WalletIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Project, ResourceApiKeyStatus } from 'waldur-js-client';
import { Page, SectionCard } from 'waldur-layout';
import { useFormatMoney } from 'waldur-shell';
import { Column, renderFieldOrDash, SimpleTable } from 'waldur-table';
import {
  NoResult,
  PropertyItem,
  PropertyList,
  SegmentedControl,
  StatCardGrid,
} from 'waldur-ui';

import { LimitRows, ProjectPageHeader } from '../components';
import { formatTokens } from '../format';
import { ServicesState } from '../PageStatus';
import { sectionHref } from '../router';
import { keyName, totalCost } from '../services';
import { Trends } from '../Trends';
import { useInferenceData } from '../useInferenceData';

type Scope = 'mine' | 'all';

const DASH = '—';

/** A count the agent reported this month for one component, if any. */
const usageOf = (key: ResourceApiKeyStatus, component: string) => {
  const value = (key.current_usages as Record<string, number> | null)?.[
    component
  ];
  return value == null ? undefined : Number(value);
};

const useColumns = (): Column<ResourceApiKeyStatus>[] => {
  const formatMoney = useFormatMoney();
  return [
    {
      title: translate('Key'),
      render: ({ row }) => <>{renderFieldOrDash(keyName(row))}</>,
    },
    {
      title: translate('Service'),
      render: ({ row }) => <>{renderFieldOrDash(row.offering_name)}</>,
    },
    {
      title: translate('Input tokens'),
      render: ({ row }) => (
        <>{renderFieldOrDash(formatTokens(usageOf(row, 'input_tokens')))}</>
      ),
    },
    {
      title: translate('Output tokens'),
      render: ({ row }) => (
        <>{renderFieldOrDash(formatTokens(usageOf(row, 'output_tokens')))}</>
      ),
    },
    {
      title: translate('Estimated cost'),
      render: ({ row }) => (
        <>{renderFieldOrDash(formatMoney(row.estimated_cost))}</>
      ),
    },
  ];
};

export const UsagePage = ({ project }: { project: Project }) => {
  const data = useInferenceData(project);
  const formatMoney = useFormatMoney();
  const columns = useColumns();
  // Someone with no key of their own (an owner looking after the project)
  // starts on everyone's: "My keys" would show an empty page.
  const [chosenScope, setScope] = useState<Scope>();
  const scope: Scope = chosenScope ?? (data.myKeys.length ? 'mine' : 'all');
  const keys = scope === 'mine' ? data.myKeys : data.keys;
  const activeServices = data.services.filter(
    (service) => service.resource.state === 'OK',
  );
  const paused = keys.filter((key) => key.state === 'Paused');
  const limited = keys.filter((key) => key.spending_limit_status?.length);

  return (
    <Page>
      <ProjectPageHeader
        project={project}
        title={translate('Usage & limits')}
        description={translate(
          'What the keys spent this month and how close they are to their limits. Services report every few hours, so this month is not final.',
        )}
        actions={
          <SegmentedControl
            value={scope}
            onValueChange={(value: string) => setScope(value as Scope)}
            options={[
              { value: 'mine', label: translate('My keys') },
              { value: 'all', label: translate('Every key in the project') },
            ]}
          />
        }
      />
      <ServicesState data={data} addHref={sectionHref(project.uuid, 'add')}>
        {() => (
          <>
            <StatCardGrid
              spaceless
              stats={[
                {
                  label: translate('Spent this month'),
                  value: formatMoney(totalCost(keys)) ?? DASH,
                  footer: translate('Estimate, at the plan’s prices'),
                },
                {
                  label: translate('Keys'),
                  value: keys.length,
                },
                {
                  label: translate('Paused keys'),
                  value: paused.length,
                  footer: paused.length
                    ? paused.map(keyName).join(', ')
                    : undefined,
                },
              ]}
            />
            <Trends
              project={project}
              services={activeServices}
              userUuid={scope === 'mine' ? data.me?.uuid : undefined}
            />
            <SectionCard
              title={translate('What the project may spend')}
              description={translate(
                'Each service’s own limits, over every key on it. When one is reached, every key on that service pauses until it resets.',
              )}
            >
              {activeServices.length ? (
                <PropertyList variant="summary" stacked>
                  {activeServices.map(({ resource }) =>
                    resource.spending_limit_status?.length ? (
                      <LimitRows
                        key={resource.uuid}
                        statuses={resource.spending_limit_status}
                        prefix={resource.offering_name}
                      />
                    ) : (
                      <PropertyItem
                        key={resource.uuid}
                        label={resource.offering_name}
                        value={translate(
                          '{spent} spent, no limit for the project',
                          {
                            spent: formatMoney(
                              (
                                resource.current_usages as Record<
                                  string,
                                  number
                                > | null
                              )?.token_cost ?? 0,
                            ),
                          },
                        )}
                      />
                    ),
                  )}
                </PropertyList>
              ) : (
                <NoResult
                  icon={<GaugeIcon weight="bold" size={24} />}
                  title={translate('No active service yet')}
                  message={translate(
                    'Each service’s limits show here once it is active.',
                  )}
                  noAction
                />
              )}
            </SectionCard>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <SectionCard
                title={translate('By key, this month')}
                className="lg:col-span-2"
              >
                {keys.length ? (
                  <SimpleTable columns={columns} rows={keys} />
                ) : (
                  <NoResult
                    icon={<KeyIcon weight="bold" size={24} />}
                    title={translate('No keys')}
                    message={
                      scope === 'mine'
                        ? translate(
                            'You have no key in this project. A project manager can issue you one.',
                          )
                        : translate('No keys in this project yet.')
                    }
                    noAction
                  />
                )}
              </SectionCard>
              <SectionCard title={translate('Limits of the keys')}>
                {limited.length ? (
                  <PropertyList variant="summary" stacked>
                    {limited.map((key) => (
                      <LimitRows
                        key={key.uuid}
                        statuses={key.spending_limit_status}
                        prefix={keyName(key)}
                        withReset
                      />
                    ))}
                  </PropertyList>
                ) : (
                  <NoResult
                    icon={<WalletIcon weight="bold" size={24} />}
                    title={translate('No spending limits')}
                    message={translate(
                      'None of these keys has a spending limit.',
                    )}
                    noAction
                  />
                )}
              </SectionCard>
            </div>
          </>
        )}
      </ServicesState>
    </Page>
  );
};
