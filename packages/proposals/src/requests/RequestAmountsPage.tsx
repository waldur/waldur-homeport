import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { FunctionComponent, useEffect, useMemo } from 'react';
import { Field, useForm, useFormState } from 'react-final-form';
import { SelectField, TextGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { marketplacePublicOfferingsRetrieve } from 'waldur-js-client';
import {
  PlanDescriptionButton,
  PREPAID_DURATION_MONTHS,
  PrepaidMonthsModeProvider,
  ReadOnlyComponentsProvider,
  TabbedPlanComponents,
} from 'waldur-marketplace';
import { EditorLoading } from 'waldur-projects';
import { FormField, FormLabel, LoadingErred } from 'waldur-ui';
import { WizardForm, WizardFormStepProps } from 'waldur-wizard';

import { offeringRequestedTotals } from '../contributions/recommendedAmounts';
import { usePublicCall } from '../publicCall';

import { AmountsComparison } from './AmountsComparison';
import { fixedRuleComponents } from './componentRules';
import { RequestBudgetBounds } from './RequestBudgetBounds';
import {
  getRequestableComponents,
  getRowLimits,
} from './requestedResourceCost';
import { useRequestFormParts } from './requestFormParts';
import { useRequestPresentation } from './requestPresentation';

const OFFERING_STALE_TIME = 3 * 60 * 1000;

/** The uuid at the end of an API url. */
const uuidOfUrl = (url: string) => url.split('/').splice(-2)[0];

const PREPAID_MONTHS_FIELD = `attributes.${PREPAID_DURATION_MONTHS}`;

// The stand-ins built from the call offering while the offering itself loads,
// or when it cannot be retrieved. Told apart by reference: their shape is the
// retrieved offering's, minus most of its plans.
const FALLBACK_OFFERINGS = new WeakSet<object>();
const isFallback = (offering: unknown) =>
  Boolean(offering) && FALLBACK_OFFERINGS.has(offering as object);

/** The page of the plan and the amounts, of a request or of an award. */
export const RequestAmountsPage: FunctionComponent<WizardFormStepProps> = (
  props,
) => {
  const { currency, pricesConcealed } = useRequestPresentation();
  const { vatExcluded, renderStartDate } = useRequestFormParts();
  const { values, hasValidationErrors } = useFormState({
    subscription: { values: true, hasValidationErrors: true },
  });
  const form = useForm();
  const { offering, mainOffering, plan, limits, attributes } = values;
  const isAward = Boolean(props.data?.award);
  // Only on the offering it was requested on: another has other components.
  const requestedResource =
    isAward &&
    props.data.requestedResource?.requested_offering.uuid === offering?.uuid
      ? props.data.requestedResource
      : undefined;

  // A call that fixes the duration caps the subscription inside it.
  const { data: call } = usePublicCall(props.data.call.uuid);

  const prepaidMonthsMode = useMemo(
    () => ({
      name: PREPAID_MONTHS_FIELD,
      maxEndDate: call?.fixed_duration_in_days
        ? DateTime.now().plus({ days: call.fixed_duration_in_days }).toISODate()
        : undefined,
      maxMonths: call?.max_prepaid_duration_months,
      // An award keeps the period its item carries: it is not seeded with one
      // the item never had, and no end date is measured from today — the
      // award is provisioned from its length.
      keepStored: isAward,
    }),
    [call?.fixed_duration_in_days, call?.max_prepaid_duration_months, isAward],
  );

  const queryData = useQuery({
    queryKey: ['offering', offering?.offering_uuid || offering?.uuid],

    queryFn: () =>
      marketplacePublicOfferingsRetrieve({
        path: { uuid: offering.offering_uuid || offering.uuid },
      }).then((response) => response.data),

    staleTime: OFFERING_STALE_TIME,
    enabled: !!(offering?.offering_uuid || offering?.uuid),
    // Don't retry for 10s or hijack the whole app when the public endpoint can't
    // serve the offering (e.g. an Unavailable offering — still a valid choice in
    // a call): fail fast and fall back to the call data below.
    retry: false,
    meta: { skipGlobalErrorRedirect: true },
  });

  // Prefer the freshly retrieved offering, but fall back to the data already
  // carried by the call's requested offering (values.offering) when the public
  // endpoint 404s it. NestedRequestedOfferingSerializer ships plan_details and
  // components, which is enough to render the preview without the retrieve.
  const offeringDetails = useMemo(() => {
    if (queryData.data) return queryData.data;
    if (!offering) return undefined;
    const fallback = {
      uuid: offering.offering_uuid || offering.uuid,
      name: offering.offering_name,
      category_title: offering.category_name,
      components: offering.components ?? [],
      plans: offering.plan_details ? [offering.plan_details] : [],
      // A request being edited carries its offering's options; without them
      // the options step would vanish whenever the retrieve fails.
      options: offering.options,
    } as unknown as typeof queryData.data;
    FALLBACK_OFFERINGS.add(fallback);
    return fallback;
  }, [queryData.data, offering]);

  // A component the call fixes is set by RequestBudgetBounds and shown, not
  // typed: the request carries the call's amount.
  const fixedComponents = useMemo(
    () =>
      isAward || !offering?.uuid
        ? new Set<string>()
        : fixedRuleComponents(call?.component_rules, offering.uuid),
    [isAward, offering?.uuid, call?.component_rules],
  );

  // Archived plans cannot be awarded; the backend refuses them.
  const planOptions = useMemo(
    () => (offeringDetails?.plans ?? []).filter((p: any) => !p.archived),
    [offeringDetails],
  );

  // Store the main offering, so that we can access to it in other steps.
  // Another offering replaces it, and the retrieved offering replaces the
  // fallback: on a first open the fallback built above is stored while the
  // retrieve is in flight, and the retrieved offering has the same uuid. Kept
  // by uuid alone, the fallback stayed — without options, so a required one
  // such as a QoS could be skipped, and with only the call's plan, so an
  // award's plan URL never resolved. A refetch, or a rebuilt fallback,
  // changes nothing.
  useEffect(() => {
    if (
      offeringDetails &&
      (mainOffering?.uuid !== offeringDetails.uuid ||
        (isFallback(mainOffering) && !isFallback(offeringDetails)))
    ) {
      form.change('mainOffering', offeringDetails);
    }
    // A chosen offering brings its plan as an url, so get the plan object from
    // the main offering. Also when that is stored already: choosing another
    // offering and then this one again leaves it as it was, but not the plan.
    if (offeringDetails?.plans) {
      if (typeof plan === 'string') {
        const planUuid = uuidOfUrl(plan);
        const planObject = offeringDetails.plans.find(
          (p) => p.uuid === planUuid,
        );
        if (planObject) {
          form.change('plan', planObject);
        }
      } else if (typeof plan !== 'object') {
        form.change('plan', null);
      }
    }
  }, [offeringDetails, mainOffering, plan, form]);
  return (
    <WizardForm
      {...props}
      submitTooltip={
        hasValidationErrors
          ? translate('Correct the highlighted fields to continue.')
          : undefined
      }
    >
      {queryData.isLoading ? (
        <EditorLoading />
      ) : offeringDetails ? (
        <div>
          <p className="mb-1.5">
            <strong>{translate('Offering')}: </strong>
            {offeringDetails.category_title} / {offeringDetails.name}
          </p>
          {isAward && (
            // The award may put an item on another plan of its offering than
            // the one the call offers; the request always takes the call's.
            <Field<any> name="plan">
              {({ input, meta }) => (
                <FormField className="mb-4">
                  <FormLabel>{translate('Plan')}</FormLabel>
                  <SelectField
                    input={input}
                    meta={meta}
                    options={planOptions}
                    getOptionValue={(option) => option.uuid}
                    getOptionLabel={(option) => option.name}
                    placeholder={translate('Select plan...')}
                    noUpdateOnBlur
                  />
                </FormField>
              )}
            </Field>
          )}
          {typeof plan === 'object' && (
            <>
              <div className="flex gap-5 border-b border-b-secondary mb-4">
                <div className="grow">
                  {!isAward && (
                    <p className="mb-0">
                      <strong>{translate('Plan')}: </strong>
                      {plan?.name}
                    </p>
                  )}
                </div>
                <PlanDescriptionButton />
              </div>
              {!isAward && offering?.uuid && (
                <RequestBudgetBounds
                  rules={call?.component_rules}
                  requestedOfferingUuid={offering.uuid}
                  components={offeringDetails.components ?? []}
                  limits={limits}
                />
              )}
              {requestedResource && (
                <div className="mb-4">
                  <AmountsComparison
                    id={`award-form-${requestedResource.uuid}`}
                    components={getRequestableComponents(
                      requestedResource.requested_offering,
                    )}
                    requested={getRowLimits(requestedResource)}
                    recommended={requestedResource.recommended_limits}
                    awarded={limits ?? {}}
                    offeringRequested={
                      props.data.proposalRequests
                        ? offeringRequestedTotals(
                            props.data.proposalRequests,
                            requestedResource.requested_offering.uuid,
                          )
                        : null
                    }
                  />
                </div>
              )}
              <div className="mb-4">
                <PrepaidMonthsModeProvider value={prepaidMonthsMode}>
                  <ReadOnlyComponentsProvider value={fixedComponents}>
                    <TabbedPlanComponents
                      inDialog
                      currency={currency}
                      vatExcluded={vatExcluded}
                      concealBillingInfo={pricesConcealed}
                      startDateRow={renderStartDate?.(offeringDetails)}
                      offering={offeringDetails}
                      plan={plan}
                      limits={limits}
                      prepaidDurationMonths={
                        attributes?.[PREPAID_DURATION_MONTHS]
                      }
                    />
                  </ReadOnlyComponentsProvider>
                </PrepaidMonthsModeProvider>
              </div>
            </>
          )}
          {isAward && (
            <TextGroup
              name="description"
              label={translate('Description')}
              maxLength={1000}
              placeholder={translate(
                'Optional note on why the award differs from the request',
              )}
            />
          )}
        </div>
      ) : queryData.isError ? (
        <LoadingErred loadData={queryData.refetch} />
      ) : null}
    </WizardForm>
  );
};
