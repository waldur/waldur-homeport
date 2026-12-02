import React, { useEffect } from 'react';
import { K8sCommonFlavor } from 'waldur-js-client';

import { FormGroup, SelectField } from '@/form';
import { BaseNumberField } from '@/form/NumberField';
import { translate } from '@/i18n';

import {
  buildWorkersPerSiteNodeGroups,
  DatacenterConfiguration,
  filterCommonFlavors,
  getWorkersPerSite,
  getWorkersPerSiteBounds,
  K8sDefaultConfiguration,
} from './k8s-types';
import { useSiteCommonFlavors } from './useSiteCommonFlavors';

interface K8sWorkersPerSiteSectionProps {
  datacenters: DatacenterConfiguration[];
  defaultConfigs?: K8sDefaultConfiguration;
  // The flavors every site has under one name, each with every site's own.
  commonFlavors: K8sCommonFlavor[];
  loadingFlavors?: boolean;
  flavorsFailed?: boolean;
  onChange: (datacenters: DatacenterConfiguration[]) => void;
}

const formatFlavor = (flavor: K8sCommonFlavor) =>
  `${flavor.name} (${flavor.cores} vCPU, ${Math.round(flavor.ram / 1024)} GB RAM)`;

/**
 * Workers per site (node_configuration_mode workers_per_site): one count used
 * on every site and one flavor, which each site runs as its own flavor of
 * that name. Stored as one worker group per site.
 */
export const K8sWorkersPerSiteSection: React.FC<
  K8sWorkersPerSiteSectionProps
> = ({
  datacenters,
  defaultConfigs,
  commonFlavors,
  loadingFlavors,
  flavorsFailed,
  onChange,
}) => {
  const { count, flavorName } = getWorkersPerSite({ datacenters });
  const { minimum, maximum } = getWorkersPerSiteBounds(defaultConfigs);
  const flavors = filterCommonFlavors(commonFlavors, 'worker', defaultConfigs);
  const sitesPicked = datacenters.every(
    (datacenter) => datacenter.openstack_infrastructure,
  );

  const update = (nextCount: number, nextFlavorName: string | undefined) =>
    onChange(
      buildWorkersPerSiteNodeGroups(
        datacenters,
        nextCount,
        commonFlavors,
        nextFlavorName,
        defaultConfigs,
      ),
    );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
      <FormGroup
        label={translate('Workers per site')}
        description={
          maximum
            ? translate('Between {minimum} and {maximum} on every site.', {
                minimum,
                maximum,
              })
            : translate('At least {minimum} on every site.', { minimum })
        }
        required
        space={4}
      >
        <BaseNumberField
          value={count ?? minimum}
          onChange={(value: any) => {
            const v = typeof value === 'object' ? value.target.value : value;
            update(parseInt(v, 10) || minimum, flavorName);
          }}
          min={minimum}
          max={maximum}
        />
      </FormGroup>
      <FormGroup
        label={translate('Worker flavor')}
        description={
          flavorsFailed
            ? translate('Unable to load the flavors of the sites.')
            : sitesPicked
              ? translate('Every site runs its own flavor of this name.')
              : translate('Pick the sites first.')
        }
        required
        space={4}
      >
        <SelectField
          input={{
            value: flavorName || '',
            onChange: (name: string) => update(count ?? minimum, name),
            onBlur: () => {},
          }}
          placeholder={translate('Select flavor...')}
          simpleValue
          isLoading={loadingFlavors}
          isDisabled={!sitesPicked || loadingFlavors}
          noOptionsMessage={() =>
            translate('The sites have no flavor in common')
          }
          options={flavors.map((flavor) => ({
            value: flavor.name,
            label: formatFlavor(flavor),
          }))}
        />
      </FormGroup>
    </div>
  );
};

/**
 * Workers per site on sites the customer picks (or the sites of picked
 * VPCs): the flavors all of them have under one name, looked up from each
 * site's own flavors.
 */
export const K8sPickedSitesWorkersPerSite: React.FC<
  Omit<
    K8sWorkersPerSiteSectionProps,
    'commonFlavors' | 'loadingFlavors' | 'flavorsFailed'
  >
> = ({ datacenters, defaultConfigs, onChange }) => {
  const { flavors, loading, failed } = useSiteCommonFlavors(
    datacenters.map((datacenter) => datacenter.openstack_infrastructure?.uuid),
    true,
  );

  // A site picked again drops its flavor: give it its own flavor of the
  // chosen name once the flavors are known. Only when a site's flavor is
  // off, so that a stored cluster is not rewritten.
  useEffect(() => {
    if (!flavors.length) {
      return;
    }
    const { count, flavorName } = getWorkersPerSite({ datacenters });
    const next = buildWorkersPerSiteNodeGroups(
      datacenters,
      count ?? getWorkersPerSiteBounds(defaultConfigs).minimum,
      flavors,
      flavorName,
      defaultConfigs,
    );
    const flavorUuids = (items: DatacenterConfiguration[]) =>
      items
        .map((item) => item.node_groups?.[0]?.openstack_flavor?.uuid)
        .join('|');
    if (flavorUuids(next) !== flavorUuids(datacenters)) {
      onChange(next);
    }
    // Only when the flavors change: the sites change them.
  }, [flavors]);

  return (
    <K8sWorkersPerSiteSection
      datacenters={datacenters}
      defaultConfigs={defaultConfigs}
      commonFlavors={flavors}
      loadingFlavors={loading}
      flavorsFailed={failed}
      onChange={onChange}
    />
  );
};
