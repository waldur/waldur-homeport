import { CheckIcon, ProhibitIcon, StorefrontIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  marketplaceOrdersCreate,
  Project,
  PublicOfferingDetails,
} from 'waldur-js-client';
import { Page, SectionCard } from 'waldur-layout';
import { showSuccess } from 'waldur-notifications';
import { useManagedMutation } from 'waldur-shell';
import {
  Badge,
  BaseButton,
  FormField,
  FormHeading,
  FormLabel,
  FormText,
  Input,
  InputGroup,
  LoadingSpinner,
  NoResult,
} from 'waldur-ui';

import { OfferingCard, ProjectPageHeader } from '../components';
import { periodLabel } from '../format';
import { useInferenceOfferings, useServices } from '../queries';
import { navigate, sectionHref } from '../router';
import {
  LimitPeriod,
  limitError,
  limitsPayload,
  offeredModels,
  serviceLimitFields,
  suggestServiceName,
} from '../services';

const OfferingChoice = ({
  offering,
  inProject,
  selected,
  onSelect,
}: {
  offering: PublicOfferingDetails;
  inProject: boolean;
  selected: boolean;
  onSelect: () => void;
}) => {
  const models = offeredModels(offering.resource_options);
  return (
    <OfferingCard
      name={offering.name}
      provider={offering.customer_name}
      thumbnail={offering.thumbnail}
      selected={selected}
      badges={
        <>
          <Badge variant="neutral" tone="outline" className="font-normal">
            {models
              ? translate('{count} models', { count: models.length })
              : translate('Models listed at the endpoint')}
          </Badge>
          {inProject ? (
            <Badge variant="neutral" tone="outline" className="font-normal">
              {translate('In this project')}
            </Badge>
          ) : null}
        </>
      }
      footer={
        <BaseButton
          variant={selected ? 'primary' : 'tertiary'}
          iconNode={selected ? <CheckIcon weight="bold" /> : undefined}
          label={selected ? translate('Chosen') : translate('Choose')}
          onClick={onSelect}
        />
      }
    >
      {offering.description ? (
        <p className="text-quaternary text-sm line-clamp-3 mb-0">
          {offering.description}
        </p>
      ) : null}
    </OfferingCard>
  );
};

/**
 * What the order form asks of someone who wants a service: its spending
 * limits for the project and a name for the invoice. The plan (one per
 * inference offering) and the terms are taken as given.
 */
const RequestForm = ({
  project,
  offering,
}: {
  project: Project;
  offering: PublicOfferingDetails;
}) => {
  const fields = useMemo(
    () => serviceLimitFields(offering.components),
    [offering],
  );
  const [amounts, setAmounts] = useState<Partial<Record<LimitPeriod, string>>>(
    () =>
      Object.fromEntries(
        fields
          .filter((field) => field.default != null)
          .map((field) => [field.period, String(field.default)]),
      ),
  );
  const [name, setName] = useState(() =>
    suggestServiceName(offering.name, project.name),
  );
  const plan = offering.plans?.[0];
  const errors = Object.fromEntries(
    fields.map((field) => [
      field.period,
      limitError(amounts[field.period], field.maximum),
    ]),
  );
  const invalid = Object.values(errors).some(Boolean) || !name.trim();

  const request = useManagedMutation({
    mutationFn: () =>
      marketplaceOrdersCreate({
        body: {
          offering: offering.url,
          project: project.url,
          plan: plan.url,
          attributes: { name: name.trim() },
          spending_limits: limitsPayload(amounts),
        },
      }),
    closeModal: false,
    errorMessage: translate('Could not request the service.'),
    // Say what actually happened: the order's state is the backend's answer.
    onSuccess: (response) => {
      const waiting = response.data?.state === 'pending-consumer';
      showSuccess(
        translate('{name} requested', { name: offering.name }),
        waiting
          ? translate(
              'It waits for approval in your organization first; then the provider sets it up.',
            )
          : translate('The provider sets it up; it shows on Overview.'),
      );
      navigate(sectionHref(project.uuid, 'overview'));
    },
  });

  if (!plan) {
    return (
      <NoResult
        icon={<ProhibitIcon weight="bold" size={24} />}
        title={translate('This service cannot be requested here')}
        message={translate(
          'It has no plan to order. Ask its provider, or request it in the portal.',
        )}
        noAction
      />
    );
  }

  return (
    <SectionCard
      title={translate('Request {name}', { name: offering.name })}
      contentClassName="flex flex-col gap-5"
    >
      {fields.length ? (
        <div className="flex flex-col gap-2">
          <FormHeading>{translate('What the project may spend')}</FormHeading>
          <FormText>
            {translate(
              'Access pauses for the whole project when a limit is reached and resumes when it resets. Leave a period empty for no limit.',
            )}
          </FormText>
          <div className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-3">
            {fields.map((field) => (
              <FormField
                key={field.period}
                controlId={`service-limit-${field.period}`}
              >
                <FormLabel>{periodLabel(field.period)}</FormLabel>
                <InputGroup invalid={!!errors[field.period]}>
                  <Input
                    id={`service-limit-${field.period}`}
                    inputMode="decimal"
                    value={amounts[field.period] ?? ''}
                    onChange={(event) =>
                      setAmounts((current) => ({
                        ...current,
                        [field.period]: event.target.value,
                      }))
                    }
                    placeholder={translate('No limit')}
                  />
                </InputGroup>
                <FormText>
                  {errors[field.period] ??
                    (field.maximum != null
                      ? translate('Up to {maximum}', {
                          maximum: field.maximum,
                        })
                      : undefined)}
                </FormText>
              </FormField>
            ))}
          </div>
        </div>
      ) : null}
      <FormField controlId="service-name">
        <FormLabel>{translate('Name on invoices')}</FormLabel>
        <Input
          id="service-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </FormField>
      <FormText>
        {translate(
          'You pay for what the keys use, at the prices the provider sets. Nothing is charged while nobody uses it.',
        )}
      </FormText>
      <div className="flex justify-end">
        <BaseButton
          variant="primary"
          label={translate('Request {name}', { name: offering.name })}
          pending={request.isPending}
          disabled={invalid || request.isPending}
          tooltip={
            invalid ? translate('Correct the limits and the name.') : undefined
          }
          onClick={() => request.mutate(undefined)}
        />
      </div>
    </SectionCard>
  );
};

export const AddServicePage = ({ project }: { project: Project }) => {
  const offerings = useInferenceOfferings();
  const services = useServices(project.uuid);
  const [selectedUuid, setSelectedUuid] = useState<string>();
  const selected = offerings.data?.find((o) => o.uuid === selectedUuid);
  const ordered = new Set(
    (services.data ?? []).map((service) => service.offering_uuid),
  );

  return (
    <Page>
      <ProjectPageHeader
        project={project}
        title={translate('Add a service')}
        description={translate(
          'Choose an inference service for this project. Once it is set up, its people can be given keys.',
        )}
      />
      {offerings.isLoading ? (
        <LoadingSpinner />
      ) : !offerings.data?.length ? (
        <NoResult
          icon={<StorefrontIcon weight="bold" size={24} />}
          title={translate('No inference service is offered yet')}
          message={translate(
            'Providers publish them in the marketplace. Ask your organization which ones you can use.',
          )}
          noAction
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {offerings.data.map((offering) => (
              <OfferingChoice
                key={offering.uuid}
                offering={offering}
                inProject={ordered.has(offering.uuid)}
                selected={offering.uuid === selectedUuid}
                onSelect={() => setSelectedUuid(offering.uuid)}
              />
            ))}
          </div>
          {selected ? (
            <RequestForm
              key={selected.uuid}
              project={project}
              offering={selected}
            />
          ) : null}
        </>
      )}
    </Page>
  );
};
