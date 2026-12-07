import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useForm, useFormState } from 'react-final-form';
import { marketplaceOfferingReleasesList } from 'waldur-js-client';

import { StepAccordionCard } from 'waldur-ui';

import { getAllPages } from '@/core/api';
import { STALE_TIME } from '@/core/constants';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { required } from '@/core/validators';
import { SelectGroup } from '@/form';
import { translate } from '@/i18n';
import { ReleaseChangelog } from '@/marketplace/releases/ReleaseChangelog';
import {
  getDefaultRelease,
  getOrderableReleases,
  getReleaseLabel,
  getStabilityLabel,
} from '@/marketplace/releases/utils';

import { FormStepProps } from '../types';

/**
 * The release the order asks for, offered when the offering publishes
 * releases. Lists the available releases the offering's minimum stability
 * admits, newest first, and starts at the newest stable one.
 */
export const FormReleaseStep = (props: FormStepProps) => {
  const form = useForm();
  const { values } = useFormState({ subscription: { values: true } });
  const pluginOptions = props.offering.plugin_options;
  const label = getReleaseLabel(pluginOptions);
  const isRequired = Boolean(pluginOptions?.release_required);
  const minimumStability = pluginOptions?.release_minimum_stability;

  const { data: releases, isLoading } = useQuery({
    queryKey: ['order-form-releases', props.offering.uuid],
    queryFn: () =>
      getAllPages((page) =>
        marketplaceOfferingReleasesList({
          query: {
            offering_uuid: props.offering.uuid,
            status: 'available',
            page,
          },
        }),
      ),
    enabled: Boolean(props.offering.uuid),
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
  });

  const orderable = useMemo(
    () => getOrderableReleases(releases ?? [], minimumStability),
    [releases, minimumStability],
  );
  const defaultVersion = getDefaultRelease(orderable)?.version;

  // Start at the newest stable release, and drop a choice another offering
  // (or a stricter minimum) no longer offers. Keyed on the list alone, so a
  // release the user cleared stays cleared.
  useEffect(() => {
    if (!releases) return;
    const current = form.getState().values?.release_version;
    if (current && orderable.some((release) => release.version === current)) {
      return;
    }
    form.change('release_version', defaultVersion);
  }, [orderable]);

  const options = useMemo(
    () =>
      orderable.map((release) => ({
        value: release.version,
        label:
          release.stability === 'stable'
            ? release.version
            : `${release.version} (${getStabilityLabel(release.stability)})`,
      })),
    [orderable],
  );

  const selected = orderable.find(
    (release) => release.version === values?.release_version,
  );

  return (
    <StepAccordionCard
      disabled={props.disabled}
      disabledReason={props.disabledReason}
      title={props.title}
      id={props.id}
      defaultOpen
    >
      {isLoading ? (
        <LoadingSpinner />
      ) : orderable.length === 0 ? (
        <p className="text-quaternary mb-0">
          {isRequired
            ? translate(
                'This offering has no {label} available to order, so it cannot be ordered yet.',
                { label },
              )
            : translate('This offering has no {label} available to order.', {
                label,
              })}
        </p>
      ) : (
        <>
          <SelectGroup
            name="release_version"
            label={label}
            placeholder={translate('Select {label}...', { label })}
            options={options}
            simpleValue
            isClearable={!isRequired}
            required={isRequired}
            validate={isRequired ? required : undefined}
          />
          {selected ? (
            <ReleaseChangelog
              changelog={selected.changelog}
              releasedAt={selected.released_at}
            />
          ) : null}
        </>
      )}
    </StepAccordionCard>
  );
};
