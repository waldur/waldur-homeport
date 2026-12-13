import React from 'react';

import { AlertItem, Checkbox } from 'waldur-ui';

import { SelectField } from '@/form';
import { FormGroup } from '@/form';
import { translate } from '@/i18n';

import {
  K8sClusterTopology,
  K8sDefaultConfiguration,
  getAvailableKubernetesVersions,
  getTopologyOptions,
  getFirewallMode,
  getLoadBalancerMode,
  validateK8sConfiguration,
  isK8sConfigurationComplete,
  isKubernetesVersionChosen,
} from './k8s-types';
import { K8sFormSection } from './K8sFormSection';

interface K8sKubernetesConfigSectionProps {
  defaultConfigs?: K8sDefaultConfiguration;
  kubernetesVersion: string;
  onKubernetesVersionChange: (version: string) => void;
  installLonghorn: boolean;
  // Workers per site: no Longhorn.
  hideLonghorn?: boolean;
  onLonghornChange: (value: boolean) => void;
  longhornDescription?: string;
  loadBalancer?: boolean;
  onLoadBalancerChange?: (value: boolean) => void;
  firewall?: boolean;
  onFirewallChange?: (value: boolean) => void;
  topology?: K8sClusterTopology;
  // Given only when the offering lets the customer pick the topology.
  onTopologyChange?: (value: K8sClusterTopology) => void;
  topologyNotice?: string;
}

export const K8sKubernetesConfigSection: React.FC<
  K8sKubernetesConfigSectionProps
> = ({
  defaultConfigs,
  kubernetesVersion,
  onKubernetesVersionChange,
  installLonghorn,
  hideLonghorn,
  onLonghornChange,
  longhornDescription,
  loadBalancer,
  onLoadBalancerChange,
  firewall,
  onFirewallChange,
  topology,
  onTopologyChange,
  topologyNotice,
}) => {
  const configurationWarnings = validateK8sConfiguration(defaultConfigs);
  const isConfigComplete = isK8sConfigurationComplete(defaultConfigs);

  return (
    <>
      {/* Configuration Warnings */}
      {configurationWarnings.length > 0 && (
        <AlertItem
          type="floating"
          variant="warning"
          className="mb-3"
          title={translate('Configuration incomplete')}
          body={
            <ul className="mb-0 mt-1.5">
              {configurationWarnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          }
        />
      )}

      {/* Kubernetes Version Selection */}
      <K8sFormSection title={translate('Kubernetes configuration')}>
        {isKubernetesVersionChosen(defaultConfigs) && (
          <FormGroup label={translate('Kubernetes version')} required space={4}>
            <SelectField
              input={{
                value: kubernetesVersion,
                onChange: onKubernetesVersionChange,
                onBlur: () => {},
              }}
              placeholder={
                isConfigComplete
                  ? translate('Select kubernetes version...')
                  : translate(
                      'Configuration incomplete - please configure offering settings',
                    )
              }
              simpleValue
              isDisabled={!isConfigComplete}
              options={getAvailableKubernetesVersions(defaultConfigs)}
            />
          </FormGroup>
        )}

        {onTopologyChange && (
          <FormGroup
            label={translate('Cluster topology')}
            description={translate(
              'Where the controller nodes run: three in one site, or one in each of three sites.',
            )}
            required
            space={4}
          >
            <SelectField
              input={{
                value: topology,
                onChange: onTopologyChange,
                onBlur: () => {},
              }}
              simpleValue
              isClearable={false}
              options={getTopologyOptions()}
            />
            {topologyNotice && (
              <AlertItem
                type="floating"
                variant="info"
                className="mt-2.5 mb-0"
                title={topologyNotice}
              />
            )}
          </FormGroup>
        )}

        {!hideLonghorn && (
          <FormGroup space={4}>
            <Checkbox
              label={translate('Install Longhorn distributed storage')}
              description={
                longhornDescription ||
                translate(
                  'Automatically install Longhorn for cloud-native distributed block storage.',
                )
              }
              id="install-longhorn"
              checked={installLonghorn}
              onCheckedChange={onLonghornChange}
            />
          </FormGroup>
        )}

        {getLoadBalancerMode(defaultConfigs) === 'optional' &&
          onLoadBalancerChange && (
            <FormGroup space={4}>
              <Checkbox
                label={translate('Include load balancer nodes')}
                description={translate(
                  'Add dedicated load balancer nodes for ingress and service exposure.',
                )}
                id="include-load-balancer"
                checked={loadBalancer}
                onCheckedChange={onLoadBalancerChange}
              />
            </FormGroup>
          )}

        {getFirewallMode(defaultConfigs) === 'optional' && onFirewallChange && (
          <FormGroup space={4}>
            <Checkbox
              label={translate('Include firewall nodes')}
              description={translate(
                'Add dedicated firewall nodes in front of the cluster.',
              )}
              id="include-firewall"
              checked={Boolean(firewall)}
              onCheckedChange={onFirewallChange}
            />
          </FormGroup>
        )}
      </K8sFormSection>
    </>
  );
};
