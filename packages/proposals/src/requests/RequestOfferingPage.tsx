import { FunctionComponent, useMemo } from 'react';
import { Field, useForm, useFormState } from 'react-final-form';
import { required, SelectField } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { EditorLoading } from 'waldur-projects';
import { AlertItem, FormField, FormLabel, LoadingErred } from 'waldur-ui';
import { WizardForm, WizardFormStepProps } from 'waldur-wizard';

import { usePublicCall } from '../publicCall';
import { useProposalResourceRows } from '../useProposalResourceRows';

import { useRequestPresentation } from './requestPresentation';

/** How many requests of the proposal already use each call offering. */
export const countRequestsByOffering = (
  rows: { uuid: string; requested_offering?: { uuid: string } }[] | undefined,
  excludeRequestUuid?: string,
): Map<string, number> => {
  const counts = new Map<string, number>();
  (rows ?? []).forEach((row) => {
    if (row.uuid === excludeRequestUuid) {
      return;
    }
    const key = row.requested_offering?.uuid;
    if (key) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  });
  return counts;
};

/** The first page of the resource request form: which offering is asked for. */
export const RequestOfferingPage: FunctionComponent<WizardFormStepProps> = (
  props,
) => {
  const { callVocabulary } = useRequestPresentation();
  const {
    data: call,
    isLoading,
    error,
    refetch,
  } = usePublicCall(props.data.call.uuid, props.data.roundUuid);
  const options = useMemo(() => {
    if (!call) return [];
    return (
      call.offerings
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        .map(({ options, ...rest }) => ({ ...rest })) // To avoid error on react-select because of group options
        // Only an offering with a plan can be priced, so only those can be
        // requested. A call can carry accepted offerings without one.
        .filter((opt) => Boolean(opt.plan))
    );
  }, [call]);

  // Distinguish "this call offers nothing" from "it offers things that are not
  // requestable" — the second is a call misconfiguration the applicant cannot
  // act on, and saying only "there are no offerings" sends them hunting.
  const hasPlanlessOfferings = Boolean(
    call?.offerings?.length && options.length === 0,
  );
  const {
    values: { offering },
  } = useFormState({ subscription: { values: true } });
  const { change, getState } = useForm();

  const isEdit = Boolean(props.data?.editingRequestUuid);
  const roundUuid = props.data.roundUuid;

  // A request saved before its offering was closed to the proposal's round:
  // the round-filtered call no longer lists it. Dropping it from the picker
  // would clear the choice, or hide the picker altogether, and leave the
  // applicant no clue that this request is what blocks submission. Keep it
  // selected and say why it has to change.
  const closedOffering =
    isEdit &&
    roundUuid &&
    call &&
    offering?.uuid &&
    // The call's own list, not the options: those also leave out an offering
    // without a plan, which the round does not explain.
    !call.offerings?.some((option) => option.uuid === offering.uuid)
      ? offering
      : null;
  const pickerOptions = useMemo(() => {
    if (!closedOffering) return options;
    // Without its `options`, as above: react-select takes them for a group.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { options: requestOptions, ...rest } = closedOffering;
    return [...options, rest];
  }, [options, closedOffering]);

  // With a round, an empty list may mean the round is closed out or that the
  // call has nothing at all; only the unfiltered call tells which.
  const needsUnfilteredCall = Boolean(
    roundUuid && call && call.offerings?.length === 0,
  );
  const { data: unfilteredCall } = usePublicCall(
    props.data.call.uuid,
    undefined,
    needsUnfilteredCall,
  );
  const callHasNoOfferings =
    !roundUuid || (unfilteredCall && unfilteredCall.offerings?.length === 0);

  // A second request on an offering the proposal already asks for is allowed
  // (another configuration, another period) and numbered at allocation, but
  // is more often a slip: say so, do not block -- unless the call allows one
  // request for it, which the backend holds to. Awards and templates are not
  // proposal requests and pass no proposal, which keeps the query off.
  const { data: existingRows } = useProposalResourceRows(
    props.data?.proposalUuid,
  );
  const requestedCounts = useMemo(
    () => countRequestsByOffering(existingRows, props.data?.editingRequestUuid),
    [existingRows, props.data?.editingRequestUuid],
  );
  const repeatCount = offering?.uuid
    ? (requestedCounts.get(offering.uuid) ?? 0)
    : 0;
  // Requests made before the limit stay as they are, and stay editable.
  const savedOfferingUuid = existingRows?.find(
    (row) => row.uuid === props.data?.editingRequestUuid,
  )?.requested_offering?.uuid;
  const isTaken = (option?: {
    uuid?: string;
    single_request_per_proposal?: boolean;
  }) =>
    Boolean(
      option?.uuid &&
      option.single_request_per_proposal &&
      option.uuid !== savedOfferingUuid &&
      requestedCounts.get(option.uuid),
    );
  const limitReached = isTaken(offering);
  const repeatNotice = !repeatCount
    ? null
    : limitReached
      ? translate(
          'This call allows one request for {offering} per proposal. Edit or remove the existing one instead.',
          { offering: offering.offering_name },
        )
      : isEdit
        ? translate(
            'Another request in this proposal already asks for {offering}.',
            { offering: offering.offering_name },
          )
        : repeatCount === 1
          ? translate(
              'You already requested {offering} in this proposal. Add it again only if you need a separate request.',
              { offering: offering.offering_name },
            )
          : translate(
              'You already requested {offering} in this proposal {count} times. Add it again only if you need a separate request.',
              { offering: offering.offering_name, count: repeatCount },
            );

  const validateOffering = (value: any) =>
    required(value) ||
    (isTaken(value)
      ? translate('This offering is already requested.')
      : undefined);

  return (
    <WizardForm {...props}>
      <div>
        {isLoading ? (
          <EditorLoading />
        ) : error ? (
          <LoadingErred loadData={refetch} />
        ) : pickerOptions.length === 0 ? (
          <div className="text-center text-quaternary">
            <h2 className="text-quaternary">
              {translate('There are no offerings to request')}
            </h2>
            {hasPlanlessOfferings ? (
              <p className="mb-0">
                {callVocabulary
                  ? translate(
                      'This call lists offerings, but none of them has a plan, so none can be requested. Ask the call manager to set one.',
                    )
                  : translate(
                      'The offerings here are not priced yet, so none can be requested. Please contact support.',
                    )}
              </p>
            ) : (
              <p className="mb-0">
                {callVocabulary
                  ? callHasNoOfferings
                    ? translate(
                        'No offerings have been added to this call yet.',
                      )
                    : translate('This call has no offerings for this round.')
                  : translate('There is nothing available to request yet.')}
              </p>
            )}
          </div>
        ) : (
          <Field<any>
            name="offering"
            validate={validateOffering}
            // Validates again once the proposal's requests are known.
            key={String(limitReached)}
          >
            {({ input, meta }) => (
              <FormField>
                <FormLabel>{translate('Offering')}</FormLabel>
                <SelectField
                  input={input}
                  meta={meta}
                  options={pickerOptions}
                  isClearable={true}
                  getOptionValue={(option) => option.uuid}
                  getOptionLabel={(option) =>
                    isTaken(option)
                      ? translate('{offering} (already requested)', {
                          offering: option.offering_name,
                        })
                      : option.offering_name
                  }
                  isOptionDisabled={isTaken}
                  placeholder={translate('Select offering...')}
                  isLoading={isLoading}
                  noUpdateOnBlur
                  onChange={(value) => {
                    input.onChange(value);
                    if (value?.uuid !== offering?.uuid) {
                      // Amounts and options belong to the offering they were
                      // entered for: carried over, they name components and
                      // options the new offering does not have, and the
                      // backend refuses the lot. So does a purchase order: it
                      // is made out to one provider, and another must not
                      // receive it. Back on the offering the request is saved
                      // on, its own values return: left empty, they would be
                      // saved over the stored ones.
                      const { initialValues } = getState();
                      const saved =
                        value && value.uuid === initialValues?.offering?.uuid
                          ? initialValues
                          : undefined;
                      change('plan', saved?.plan ?? value?.plan);
                      change('limits', saved?.limits ?? {});
                      change('attributes', saved?.attributes ?? {});
                      change(
                        'purchase_order_reference',
                        saved?.purchase_order_reference ?? '',
                      );
                      change('attachment', null);
                    }
                  }}
                />
              </FormField>
            )}
          </Field>
        )}
        {closedOffering && (
          <AlertItem
            variant="warning"
            type="floating"
            className="mt-4"
            title={translate(
              "{offering} is not open to this proposal's round. Choose another offering; until then the proposal cannot be submitted.",
              { offering: closedOffering.offering_name },
            )}
          />
        )}
        {repeatNotice && pickerOptions.length > 0 && (
          <AlertItem
            variant={limitReached ? 'error' : 'warning'}
            type="floating"
            className="mt-4"
            title={translate('Already requested in this proposal')}
            body={repeatNotice}
          />
        )}
        {offering && (
          <p className="mt-4">
            <strong>{translate('Service provider')}: </strong>
            {offering.provider_name}
          </p>
        )}
      </div>
    </WizardForm>
  );
};
