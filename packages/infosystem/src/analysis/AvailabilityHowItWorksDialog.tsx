import { ArrowRightIcon } from '@phosphor-icons/react';
import { FC, Fragment, ReactNode } from 'react';
import { formatUsageValue } from 'waldur-i18n-runtime';
import { translate } from 'waldur-i18n-runtime';
import { AlertItem, Badge, Tag } from 'waldur-ui';
import { AppLink } from 'waldur-ui';
import { useModal } from 'waldur-ui';
import { CloseDialogButton } from 'waldur-ui';
import { ModalDialog } from 'waldur-ui';

import {
  AnalysisData,
  AvailabilityAnalysis,
  countsSitesOnce,
  DOWNTIME_PERIODS,
  formatDowntime,
  formatPercent,
  formatFactor,
  formatResult,
  getAvailability,
  getComponentLines,
  getDowntime,
  getExclusionReasonLabel,
  getHeadlineValue,
  getMissingPromiseNames,
  getPathLines,
  getSinglePointReasonLabel,
  getSinglePoints,
  MissingPromise,
} from './availability';
import { formatAvailabilityValue, TargetBadge } from './AvailabilityParts';
import { Formula } from './Formula';

const Section: FC<{
  title: string;
  rule: ReactNode;
  children?: ReactNode;
}> = ({ title, rule, children }) => (
  <section className="flex flex-col gap-3">
    <h4 className="mb-0">{title}</h4>
    <div className="flex flex-col gap-2 text-secondary">{rule}</div>
    {children && (
      <div className="flex flex-col gap-2 rounded-lg border border-secondary p-3">
        <div className="text-xs font-semibold uppercase text-tertiary">
          {translate('This infosystem')}
        </div>
        {children}
      </div>
    )}
  </section>
);

const MissingPromiseItem: FC<{ item: MissingPromise }> = ({ item }) => {
  const { closeDialog } = useModal();
  const label =
    item.offering_uuid && item.customer_uuid ? (
      // Following the link leaves the dialog behind: close it first.
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
      <span onClick={() => closeDialog()}>
        <AppLink
          to="marketplace-offering-update"
          params={{
            uuid: item.customer_uuid,
            offering_uuid: item.offering_uuid,
            tab: 'availability_promise',
          }}
          className="text-brand-secondary hover:underline"
        >
          {item.offering}
        </AppLink>
      </span>
    ) : (
      <span className="font-medium">{item.offering}</span>
    );
  return (
    <li>
      {label}
      {item.components.length > 0 && (
        <span className="text-tertiary">
          {' — '}
          {translate('used by {names}', { names: item.components.join(', ') })}
        </span>
      )}
    </li>
  );
};

const SourcesSection: FC<{ availability: AvailabilityAnalysis }> = ({
  availability,
}) => {
  const sites = new Map<string, number | null>();
  availability.components.forEach((component) =>
    component.sites.forEach((site) => sites.set(site.site, site.site_value)),
  );
  const offerings = new Map<string, number | null>();
  availability.components.forEach((component) =>
    component.sites.forEach((site) =>
      site.resources.forEach((resource) => {
        if (resource.offering) offerings.set(resource.offering, resource.value);
      }),
    ),
  );
  return (
    <Section
      title={translate('1. Where the numbers come from')}
      rule={
        <>
          <p className="mb-0">
            {translate(
              "Every offering can state an availability promise: the share of time its resources are up, from a contract, a target or a measurement. A resource counts with its offering's promise.",
            )}
          </p>
          <p className="mb-0">
            {translate(
              "A site's own availability (power, network, the cloud's control plane) is the promise of the offering that defines the site, usually the cloud the machines run in. Copies in one site share its failures.",
            )}
          </p>
          <p className="mb-0">
            {translate(
              "Staff and the offering's provider (owners and service managers of the organization offering it) set the promise on the offering's page, under Public information, Availability promise.",
            )}
          </p>
        </>
      }
    >
      {offerings.size > 0 && (
        <Formula
          testId="promise-lines"
          lines={[...offerings].map(
            ([name, value]) =>
              `${name}: ${value === null ? '?' : formatPercent(value)}`,
          )}
        />
      )}
      {sites.size > 0 && (
        <Formula
          testId="site-lines"
          lines={[...sites].map(
            ([name, value]) =>
              `${translate('site {name}', { name })}: ${
                value === null ? '?' : formatPercent(value)
              }`,
          )}
        />
      )}
      {availability.missing_promises.length > 0 ? (
        <div>
          <p className="mb-1 text-secondary">
            {translate('These offerings promise nothing yet:')}
          </p>
          <ul className="mb-0 ps-5 list-disc">
            {availability.missing_promises.map((item) => (
              <MissingPromiseItem key={item.offering} item={item} />
            ))}
          </ul>
        </div>
      ) : (
        <p className="mb-0 text-secondary">
          {translate('Every offering on the service path has a promise.')}
        </p>
      )}
    </Section>
  );
};

const ComponentSection: FC<{ availability: AvailabilityAnalysis }> = ({
  availability,
}) => {
  const onPath = availability.path
    .map((name) =>
      availability.components.find((component) => component.name === name),
    )
    .filter(Boolean);
  const quorum = onPath.some((component) => component.required_count > 1);
  return (
    <Section
      title={translate('2. One component')}
      rule={
        <>
          {countsSitesOnce(availability) ? (
            <>
              <p className="mb-0">
                {translate(
                  'Copies of a component serve while any of them is up. Given its site is up, its pool is:',
                )}
              </p>
              <Formula lines={['P = 1 − Π(1 − aᵢ)']} />
              <p className="mb-0">
                {translate(
                  'Here aᵢ is the promise of each copy. The site is a separate factor: it is counted once for the whole service, on the path below.',
                )}
              </p>
            </>
          ) : (
            <>
              <p className="mb-0">
                {translate(
                  'Copies in one site serve while any of them is up, and only while the site itself is:',
                )}
              </p>
              <Formula lines={['A(site) = s × (1 − Π(1 − aᵢ))']} />
              <p className="mb-0">
                {translate(
                  'Here s is the availability of the site and aᵢ the promise of each copy. Copies in several sites serve while any site does:',
                )}
              </p>
              <Formula lines={['A = 1 − Π(1 − A(site))']} />
            </>
          )}
          <p className="mb-0">
            {translate(
              'A component that needs more than one copy up (a quorum database: 2 of 3) counts the chance that at least that many are up, k of n, instead of any one.',
            )}
          </p>
        </>
      }
    >
      {onPath.length ? (
        <Formula
          testId="component-lines"
          lines={onPath.flatMap((component) => getComponentLines(component))}
        />
      ) : (
        <p className="mb-0 text-secondary">
          {translate('No component is on the service path.')}
        </p>
      )}
      {countsSitesOnce(availability) && availability.sites.length > 0 && (
        <Formula
          testId="site-factor-lines"
          lines={availability.sites.map(
            (site) => `s(${site.site}) = ${formatFactor(site.value)}`,
          )}
        />
      )}
      {quorum && (
        <p className="mb-0 text-sm text-tertiary">
          {translate(
            'P(≥ k of n up) is the chance that at least k of the n copies are up at once.',
          )}
        </p>
      )}
    </Section>
  );
};

/** The service path as chips: entry points marked, each step an arrow. */
const PathChain: FC<{ availability: AvailabilityAnalysis }> = ({
  availability,
}) => (
  <div className="flex flex-wrap items-center gap-2" data-testid="service-path">
    {availability.path.map((name, index) => (
      <Fragment key={name}>
        {index > 0 && (
          <ArrowRightIcon
            className="text-tertiary"
            aria-hidden="true"
            weight="bold"
          />
        )}
        <Tag
          size="sm"
          className={
            name === availability.limiting_component
              ? 'border-danger text-danger'
              : undefined
          }
        >
          {name}
          {availability.entry_points.includes(name) &&
            ` (${translate('entry point')})`}
        </Tag>
      </Fragment>
    ))}
  </div>
);

const PathSection: FC<{ availability: AvailabilityAnalysis }> = ({
  availability,
}) => (
  <Section
    title={translate('3. The service path')}
    rule={
      <>
        <p className="mb-0">
          {translate(
            'The service starts at its entry points: the components marked as one, else the web components, else those nothing depends on (but for operator access and monitoring). The path is every critical component reached from them over hard dependencies.',
          )}
        </p>
        {countsSitesOnce(availability) ? (
          <>
            <p className="mb-0">
              {translate(
                'The service is up while every component on the path is. With one site, the site and the pools multiply:',
              )}
            </p>
            <Formula lines={['A = s × Π P(c)']} />
            <p className="mb-0">
              {translate(
                'With several sites, each combination of sites up and down is weighed by its probability, and counts the components that still have a copy in a site that is up.',
              )}
            </p>
            <AlertItem
              type="floating"
              variant="info"
              title={translate('Why the site counts once')}
              body={translate(
                'Components in the same site fail together: when the site is down, all of them are. Multiplying its availability into each of them would count one outage several times and make the service look less available than it is.',
              )}
            />
          </>
        ) : (
          <>
            <p className="mb-0">
              {translate(
                'The service is up while every component on the path is, so their figures multiply. Each counts once, however many tiers use it.',
              )}
            </p>
            <Formula lines={['A = Π A(c)']} />
          </>
        )}
      </>
    }
  >
    <p className="mb-0 text-secondary">
      {availability.entry_points_derived
        ? translate('Entry points, derived: {names}', {
            names: availability.entry_points.join(', ') || '—',
          })
        : translate('Entry points, as set: {names}', {
            names: availability.entry_points.join(', ') || '—',
          })}
    </p>
    {availability.path.length > 0 && <PathChain availability={availability} />}
    {availability.path.length > 0 && (
      <Formula testId="path-lines" lines={getPathLines(availability)} />
    )}
    {availability.method === 'approximate' && (
      <p className="mb-0 text-sm text-tertiary">
        {translate(
          'With more than 12 sites, the combinations are too many to weigh each: the figure is an approximation.',
        )}
      </p>
    )}
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">
        {formatAvailabilityValue(availability)}
      </span>
      <TargetBadge availability={availability} />
      {availability.limiting_component && (
        <span className="text-tertiary">
          {translate('limited by {name}', {
            name: availability.limiting_component,
          })}
        </span>
      )}
      {availability.limiting_site && (
        <span className="text-tertiary">
          {translate('limited by the site {site}', {
            site: availability.limiting_site,
          })}
        </span>
      )}
    </div>
    {availability.status === 'partial' && (
      <p className="mb-0 text-sm text-tertiary">
        {translate(
          'Components without a promise count as always up, so the figure is an upper bound.',
        )}
      </p>
    )}
  </Section>
);

const ExcludedSection: FC<{ availability: AvailabilityAnalysis }> = ({
  availability,
}) => (
  <Section
    title={translate('4. What does not count')}
    rule={
      <p className="mb-0">
        {translate(
          'Components reached only over a soft dependency, components marked as not critical, and components off the path do not lower the figure. Operator access, such as a bastion, gets a figure of its own. A component whose details are hidden from you counts as unknown.',
        )}
      </p>
    }
  >
    {availability.excluded.length ? (
      <ul className="mb-0 ps-5 list-disc" data-testid="excluded-list">
        {availability.excluded.map((item) => (
          <li key={item.name}>
            <span className="font-medium">{item.name}</span>
            {': '}
            {getExclusionReasonLabel(item.reason)}
            {item.reason === 'operator-access' &&
              availability.operator_access?.value !== null &&
              availability.operator_access?.value !== undefined &&
              ` (${formatPercent(availability.operator_access.value)})`}
          </li>
        ))}
      </ul>
    ) : (
      <p className="mb-0 text-secondary">
        {translate('Every component counts.')}
      </p>
    )}
  </Section>
);

const SinglePointsSection: FC<{ analysis: AnalysisData }> = ({ analysis }) => {
  const points = getSinglePoints(analysis);
  return (
    <Section
      title={translate('5. Single points of failure')}
      rule={
        <p className="mb-0">
          {translate(
            'A component on the service path is a single point of failure when it has fewer copies than it needs plus one, and single-site when all its copies share one site. Components off the path never are.',
          )}
        </p>
      }
    >
      {points.length ? (
        <ul className="mb-0 ps-5 list-disc" data-testid="spof-list">
          {points.map((point) => (
            <li key={point.name}>
              <span className="font-medium">{point.name}</span>
              {point.reason && `: ${getSinglePointReasonLabel(point.reason)}`}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-0 text-secondary">{translate('None found')}</p>
      )}
      {analysis.single_site && (
        <p className="mb-0 text-secondary">
          {translate('Every component on the path is in one site: {site}.', {
            site: analysis.single_site,
          })}
        </p>
      )}
    </Section>
  );
};

const formatMinutes = (minutes: number) =>
  formatUsageValue(Math.round(minutes));

const DowntimeSection: FC<{ availability: AvailabilityAnalysis }> = ({
  availability,
}) => {
  const value = getHeadlineValue(availability);
  const downtime = getDowntime(availability);
  return (
    <Section
      title={translate('6. Downtime')}
      rule={
        <>
          <p className="mb-0">
            {translate(
              'The time the service is expected to be down is what remains of the period:',
            )}
          </p>
          <Formula
            lines={[
              `${translate('a year')}: (1 − A) × ${formatMinutes(DOWNTIME_PERIODS.year)} min`,
              `${translate('a month')}: (1 − A) × ${formatMinutes(DOWNTIME_PERIODS.month)} min`,
            ]}
          />
        </>
      }
    >
      {downtime && value !== null ? (
        <Formula
          testId="downtime-lines"
          lines={[
            `${translate('a year')}: (1 − ${formatResult(value)}) × ${formatMinutes(DOWNTIME_PERIODS.year)} = ${formatMinutes(downtime.year_minutes)} min ≈ ${formatDowntime(downtime.year_minutes)}`,
            `${translate('a month')}: (1 − ${formatResult(value)}) × ${formatMinutes(DOWNTIME_PERIODS.month)} = ${formatMinutes(downtime.month_minutes)} min ≈ ${formatDowntime(downtime.month_minutes)}`,
          ]}
        />
      ) : (
        <p className="mb-0 text-secondary">
          {translate('Unknown until the promises are set.')}
        </p>
      )}
    </Section>
  );
};

/**
 * How the availability and single points of failure are worked out: each
 * section gives the rule, then this infosystem's numbers.
 */
export const AvailabilityHowItWorksDialog: FC<{
  resolve: { analysis: AnalysisData };
}> = ({ resolve: { analysis } }) => {
  const availability = getAvailability(analysis);
  return (
    <ModalDialog
      title={translate('How availability is calculated')}
      closeButton
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      {availability ? (
        <div className="flex flex-col gap-6">
          <SourcesSection availability={availability} />
          <ComponentSection availability={availability} />
          <PathSection availability={availability} />
          <ExcludedSection availability={availability} />
          <SinglePointsSection analysis={analysis} />
          <DowntimeSection availability={availability} />
        </div>
      ) : (
        <AlertItem
          type="floating"
          variant="info"
          title={translate('Not calculated yet')}
          body={
            <>
              {translate(
                'The availability is calculated from the promises of the offerings in use, once the server supports it.',
              )}
              {getMissingPromiseNames(analysis).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {getMissingPromiseNames(analysis).map((name) => (
                    <Badge key={name} variant="neutral">
                      {name}
                    </Badge>
                  ))}
                </div>
              )}
            </>
          }
        />
      )}
    </ModalDialog>
  );
};
