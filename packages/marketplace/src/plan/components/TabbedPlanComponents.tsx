import { ComponentType, FunctionComponent, ReactNode } from 'react';
import { Form } from 'react-final-form';
import { translate } from 'waldur-i18n-runtime';
import {
  BasePublicPlan,
  LimitPeriodEnum,
  PublicOfferingDetails,
  Offering,
} from 'waldur-js-client';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from 'waldur-ui';

import { useOrderPrices } from '../orderPrices';
import { PlanCurrencyProvider } from '../planCurrency';
import { LIMIT_PERIODS, useComponentsDetailPrices } from '../prices';
import { Limits } from '../types';

import { OneTimeTab } from './OneTimeTab';
import { PeriodicTab } from './PeriodicTab';
import { PlanDetailsTableProps } from './types';
import { WarningTooltip } from './WarningTooltip';

// A stable no-op submit for the inert read-only Form (see TabbedPlanComponents).
const NOOP_SUBMIT = () => undefined;

const getCostTabLabel = (period: LimitPeriodEnum): string => {
  switch (period) {
    case 'quarterly':
      return translate('Quarterly cost');
    case 'annual':
      return translate('Annual cost');
    case 'total':
      return translate('One time cost');
    default:
      return translate('Monthly cost');
  }
};

// Every price on one right-hand axis: a row total, the table total and the
// yearly estimate are the same kind of figure and are read down a column.
const CONTAINER_CLASS =
  '[&_[data-slot=property-term]]:text-secondary [&_[data-slot=property-description]]:text-tertiary [&_[data-slot=property-value]]:text-quaternary [&_[data-slot=property-actions]]:text-end [&_[data-slot=property-actions]]:font-medium [&_[data-slot=property-actions]]:text-quaternary';

/** In a dialog the rows share with other blocks, a frame of their own. */
const Rows = ({
  framed,
  children,
}: {
  framed?: boolean;
  children: ReactNode;
}) =>
  framed ? (
    <Card bordered>
      <CardContent className="px-4 py-0">{children}</CardContent>
    </Card>
  ) : (
    <>{children}</>
  );

const PureDetailsTable: FunctionComponent<
  PlanDetailsTableProps &
    Pick<TabbedPlanComponentsProps, 'inDialog' | 'vatExcluded' | 'startDateRow'>
> = (props) => {
  const { periodic, oneTime } = useComponentsDetailPrices(props);

  if (props.components.length === 0) {
    return null;
  }

  if (!periodic.hasPeriodicCost && !oneTime.hasOneTimeCost) {
    return null;
  }

  const canShowTab = (period: LimitPeriodEnum) =>
    periodic.limitedRowsByPeriod[period].rows.length > 0 ||
    (period === 'month' && periodic.hasMonthlyCost);

  if (props.concealBillingInfo) {
    return (
      <div className={CONTAINER_CLASS}>
        <Rows framed={props.inDialog}>
          {oneTime.hasOneTimeCost && (
            <OneTimeTab
              oneTime={oneTime}
              startDateRow={props.startDateRow}
              viewMode={props.viewMode}
              concealBillingInfo
              offering={props.offering}
            />
          )}
          {periodic.hasPeriodicCost &&
            LIMIT_PERIODS.map(
              (period) =>
                canShowTab(period) && (
                  <PeriodicTab
                    key={period}
                    periodic={periodic}
                    limitPeriod={period}
                    viewMode={props.viewMode}
                    readOnlyLimits={props.readOnlyLimits}
                    periodKeys={props.periodKeys}
                    periods={props.periods}
                    unit={props.unit}
                    concealBillingInfo
                    offering={props.offering}
                  />
                ),
            )}
        </Rows>
      </div>
    );
  }

  const defaultActiveKey = oneTime.hasOneTimeCost
    ? 'onetime'
    : 'periodic-' + LIMIT_PERIODS.find((per) => canShowTab(per));

  const tabs: Array<{
    eventKey: string;
    title: ReactNode;
    content: ReactNode;
  }> = [
    ...(props.extraTabs || []).map((tab) => ({
      eventKey: tab.eventKey,
      title: tab.title,
      content: <tab.component />,
    })),
    ...(oneTime.hasOneTimeCost
      ? [
          {
            eventKey: 'onetime',
            title: getCostTabLabel('total'),
            content: (
              <OneTimeTab
                oneTime={oneTime}
                startDateRow={props.startDateRow}
                viewMode={props.viewMode}
                concealBillingInfo={props.concealBillingInfo}
                offering={props.offering}
              />
            ),
          },
        ]
      : []),
    ...(periodic.hasPeriodicCost
      ? LIMIT_PERIODS.filter(canShowTab).map((period) => ({
          eventKey: `periodic-${period}`,
          title: getCostTabLabel(period),
          content: (
            <PeriodicTab
              periodic={periodic}
              limitPeriod={period}
              viewMode={props.viewMode}
              readOnlyLimits={props.readOnlyLimits}
              periodKeys={props.periodKeys}
              periods={props.periods}
              unit={props.unit}
              concealBillingInfo={props.concealBillingInfo}
              offering={props.offering}
            />
          ),
        }))
      : []),
  ];

  // In a dialog a lone tab is the frame's title: it still names the period.
  if (props.inDialog && tabs.length === 1) {
    return (
      <Card bordered className={CONTAINER_CLASS}>
        <CardHeader className="min-h-[40px] border-b border-b-secondary py-0 [--card-header-mx:0px] [--card-header-px:16px]">
          <CardTitle
            as="h3"
            className="my-0 text-base leading-6 font-medium text-secondary"
          >
            {tabs[0].title}
            {!props.viewMode && (
              <WarningTooltip inline vatExcluded={props.vatExcluded} />
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 py-0">{tabs[0].content}</CardContent>
      </Card>
    );
  }

  // A lone "Monthly cost" tab is chrome with no navigational function — the
  // table below already reads "per month" and "/mo" — so its pane is shown
  // directly. Every other label ("One time cost", "Quarterly cost", ...) is the
  // only place its period is named, so those keep the bar even when alone.
  if (tabs.length === 1 && tabs[0].eventKey === 'periodic-month') {
    return (
      <div className={CONTAINER_CLASS}>
        {/* The bar is also where WarningTooltip lives — keep it in edit mode. */}
        {!props.viewMode && (
          <div className="flex mb-1.5">
            <WarningTooltip vatExcluded={props.vatExcluded} />
          </div>
        )}
        {tabs[0].content}
      </div>
    );
  }

  const tabbed = (
    <Tabs mount="all" defaultValue={defaultActiveKey}>
      {/* TABS — 16px between the bar and the table under it. */}
      <TabsList className={props.inDialog ? 'px-4 pt-3' : 'mb-[16px]'}>
        {tabs.map((tab) => (
          <TabsTrigger key={tab.eventKey} value={tab.eventKey}>
            {tab.title}
          </TabsTrigger>
        ))}
        {/* WarningTooltip reads submit errors via useFormState, so it must
              not render outside a <Form> — e.g. the read-only proposal
              resource-request view passes viewMode with no surrounding form. */}
        {!props.viewMode &&
          (props.inDialog ? (
            // On the labels' line: the triggers have the same space below.
            <div className="mb-3 flex h-5 items-center">
              <WarningTooltip inline vatExcluded={props.vatExcluded} />
            </div>
          ) : (
            <WarningTooltip vatExcluded={props.vatExcluded} />
          ))}
      </TabsList>

      {/* CONTENT */}
      {/* The first row's own top padding is dropped so the two gaps do not add up to 32px. */}
      <div
        className={
          props.inDialog
            ? 'px-4'
            : '[&_[data-slot=property-list]>[data-slot=property-item]:first-child]:pt-0'
        }
      >
        {tabs.map((tab) => (
          <TabsContent key={tab.eventKey} value={tab.eventKey}>
            {tab.content}
          </TabsContent>
        ))}
      </div>
    </Tabs>
  );

  return props.inDialog ? (
    <Card bordered className={CONTAINER_CLASS}>
      {tabbed}
    </Card>
  ) : (
    <div className={CONTAINER_CLASS}>{tabbed}</div>
  );
};

export interface TabbedPlanComponentsProps {
  /** The currency of the deployment (`CURRENCY_NAME`). */
  currency: string;
  /** Prices come without VAT, which the tooltip beside them says. */
  vatExcluded?: boolean;
  /** Asks for the order's start date, above the subscription period. */
  startDateRow?: ReactNode;
  offering: PublicOfferingDetails | Offering;
  plan?: BasePublicPlan;
  limits?: Limits;
  viewMode?: boolean;
  /** Among a dialog's other blocks: a frame around the tabs and rows, and a
   * lone tab becomes its title. */
  inDialog?: boolean;
  /** Render the limit quantities without inputs; see ControlRows. */
  readOnlyLimits?: boolean;
  /** Leave out the prices. Prepaid rows still show theirs. */
  concealBillingInfo?: boolean;
  /** Prepaid subscription length, where it is named in months (see PrepaidMonthsMode). */
  prepaidDurationMonths?: number;
  extraTabs?: Array<{
    title: ReactNode;
    eventKey: string;
    component: ComponentType;
  }>;
}

const PlanComponentsBody = (props: TabbedPlanComponentsProps) => {
  const prices = useOrderPrices(props);
  return <PureDetailsTable {...props} {...prices} />;
};

// The plan-components subtree is order-form-oriented: several descendants
// (useOrderPrices, PrepaidRow's useOrderFormValues, WarningTooltip) read
// react-final-form state via hooks that throw outside a <Form>. In edit mode an
// order form is always in context. In read-only viewMode (proposal resource
// requests, public offering pricing) there is none, so wrap the subtree in an
// inert Form purely to satisfy those hooks — the displayed values come from
// props, and nothing is editable while viewMode is set.
export const TabbedPlanComponents = (props: TabbedPlanComponentsProps) => (
  <PlanCurrencyProvider value={props.currency}>
    {props.viewMode ? (
      <Form onSubmit={NOOP_SUBMIT}>
        {() => <PlanComponentsBody {...props} />}
      </Form>
    ) : (
      <PlanComponentsBody {...props} />
    )}
  </PlanCurrencyProvider>
);
