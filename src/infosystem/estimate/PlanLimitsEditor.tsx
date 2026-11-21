import { useQuery } from '@tanstack/react-query';
import { FC, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Form } from 'react-final-form';
import {
  marketplacePublicOfferingsRetrieve,
  Offering,
  PublicOfferingDetails,
} from 'waldur-js-client';

import { STALE_TIME } from '@/core/constants';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import {
  getFormLimitParser,
  getFormLimitSerializer,
} from '@/marketplace/common/registry';
import { PlanTotalsVisibilityProvider } from '@/marketplace/details/plan/planTotalsVisibility';
import { TabbedPlanComponents } from '@/marketplace/details/plan/TabbedPlanComponents';
import { getDefaultLimits } from '@/marketplace/offerings/utils';

const NOOP_SUBMIT = () => undefined;

const usePublicOffering = (offeringUuid: string | undefined) =>
  useQuery({
    queryKey: ['InfosystemPublicOffering', offeringUuid],
    queryFn: () =>
      marketplacePublicOfferingsRetrieve({ path: { uuid: offeringUuid } }).then(
        (response) => response.data,
      ),
    enabled: Boolean(offeringUuid),
    staleTime: STALE_TIME,
  });

interface PlanLimitsEditorProps {
  offeringUuid: string | undefined;
  planUuid: string | undefined;
  /**
   * The starting quantities in the API's units (a resource's current
   * limits); the plan's defaults, or its minimums, when left out.
   */
  initialLimits?: Record<string, number>;
  /** The quantities in the API's units, as the estimate takes them. */
  onChange(limits: Record<string, number>): void;
  /** Shown when the offering or plan cannot be read. */
  fallback: ReactNode;
}

/**
 * The order form's plan component editor -- limit components with their
 * units, bounds and prices -- in a form of its own, for one change of a
 * scenario. It reads `plan` and `limits` from the form values, as it does in
 * the checkout; quantities are converted between the form's units and the
 * API's by the offering type's limit parser and serializer.
 */
export const PlanLimitsEditor: FC<PlanLimitsEditorProps> = ({
  offeringUuid,
  planUuid,
  initialLimits,
  onChange,
  fallback,
}) => {
  const {
    data: offering,
    isLoading,
    isError,
  } = usePublicOffering(offeringUuid);
  const plan = offering?.plans?.find((item) => item.uuid === planUuid);

  // Seeded once per offering and plan: later edits live in the form.
  const [seed] = useState(initialLimits);
  const initialValues = useMemo(() => {
    if (!offering || !plan) return undefined;
    const limits = seed
      ? getFormLimitParser(offering.type)(seed)
      : getDefaultLimits(offering as unknown as Offering);
    return { plan, limits };
  }, [offering, plan, seed]);

  if (!offeringUuid || !planUuid) return null;
  if (isLoading) return <LoadingSpinner />;
  if (isError || !offering || !plan) return <>{fallback}</>;

  const serialize = getFormLimitSerializer(offering.type);

  return (
    <Form onSubmit={NOOP_SUBMIT} initialValues={initialValues}>
      {({ values }) => (
        <>
          <LimitsReporter
            limits={values.limits}
            serialize={serialize}
            onChange={onChange}
          />
          {/* The estimate below prices the scenario as the invoice does;
              the editor's own sums would disagree with it. */}
          <PlanTotalsVisibilityProvider value={false}>
            <TabbedPlanComponents
              offering={offering as PublicOfferingDetails}
              plan={plan}
              limits={values.limits}
            />
          </PlanTotalsVisibilityProvider>
        </>
      )}
    </Form>
  );
};

// FormSpy's onChange fires while the form renders, so updating the parent
// from it warns; report the limits after the render instead.
const LimitsReporter: FC<{
  limits: Record<string, any> | undefined;
  serialize: (limits: Record<string, any>) => Record<string, any> | undefined;
  onChange: (limits: Record<string, any>) => void;
}> = ({ limits, serialize, onChange }) => {
  const serialized = JSON.stringify(serialize(limits || {}) || {});
  // A parent's inline callback is a new function on every render; reporting
  // only when the limits change keeps that from looping.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    onChangeRef.current(JSON.parse(serialized));
  }, [serialized]);
  return null;
};
