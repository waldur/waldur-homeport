import { useQuery } from '@tanstack/react-query';
import { FC, useEffect, useMemo } from 'react';
import { FieldRenderProps } from 'react-final-form';
import {
  marketplaceOfferingReleasesList,
  ReleaseStabilityEnum,
} from 'waldur-js-client';

import { getAllPages } from '@/core/api';
import { STALE_TIME } from '@/core/constants';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { SelectField } from '@/form';
import { translate } from '@/i18n';

import { ReleaseChangelog } from './ReleaseChangelog';
import {
  getDefaultRelease,
  getOrderableReleases,
  getStabilityLabel,
} from './utils';

interface ReleaseOptionFieldProps extends FieldRenderProps<string> {
  offeringUuid?: string;
  minimumStability?: ReleaseStabilityEnum | null;
  // What the offering calls a release: the option's label.
  releaseLabel: string;
  isRequired?: boolean;
}

/**
 * An order option of the release type: the release the order asks for.
 * Lists the available releases the offering's minimum stability admits,
 * newest first, starts at the newest stable one, and shows the changelog of
 * the one picked.
 */
export const ReleaseOptionField: FC<ReleaseOptionFieldProps> = ({
  input,
  offeringUuid,
  minimumStability,
  releaseLabel,
  isRequired,
}) => {
  const { data: releases, isLoading } = useQuery({
    queryKey: ['order-form-releases', offeringUuid],
    queryFn: () =>
      getAllPages((page) =>
        marketplaceOfferingReleasesList({
          query: { offering_uuid: offeringUuid, status: 'available', page },
        }),
      ),
    enabled: Boolean(offeringUuid),
    staleTime: STALE_TIME,
    refetchOnWindowFocus: false,
  });

  const orderable = useMemo(
    () => getOrderableReleases(releases ?? [], minimumStability),
    [releases, minimumStability],
  );
  const defaultVersion = getDefaultRelease(orderable)?.version;

  // Start at the newest stable release, and drop a choice the offering no
  // longer offers. Keyed on the list alone, so a release the user cleared
  // stays cleared.
  useEffect(() => {
    if (!releases) return;
    if (
      input.value &&
      orderable.some((release) => release.version === input.value)
    ) {
      return;
    }
    input.onChange(defaultVersion);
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

  if (isLoading) {
    return <LoadingSpinner />;
  }
  if (orderable.length === 0) {
    return (
      <p className="text-quaternary mb-0">
        {isRequired
          ? translate(
              'This offering has no {label} available to order, so it cannot be ordered yet.',
              { label: releaseLabel },
            )
          : translate('This offering has no {label} available to order.', {
              label: releaseLabel,
            })}
      </p>
    );
  }
  const selected = orderable.find((release) => release.version === input.value);
  return (
    <>
      <SelectField
        // A cleared choice is no release, which the order leaves out: the
        // backend takes no null.
        input={{
          ...input,
          onChange: (value) => input.onChange(value ?? undefined),
        }}
        placeholder={translate('Select {label}...', { label: releaseLabel })}
        options={options}
        simpleValue
        noUpdateOnBlur
        isClearable={!isRequired}
      />
      {selected ? (
        <ReleaseChangelog
          changelog={selected.changelog}
          releasedAt={selected.released_at}
        />
      ) : null}
    </>
  );
};
