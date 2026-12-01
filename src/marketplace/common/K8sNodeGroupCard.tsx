import { TrashIcon } from '@phosphor-icons/react';

import { Badge, BaseButton } from 'waldur-ui';

import { SelectField } from '@/form';
import { FormGroup } from '@/form';
import { BaseInputField } from '@/form/InputField';
import { BaseNumberField } from '@/form/NumberField';
import { translate } from '@/i18n';

import {
  CommonFlavorSource,
  DatacenterNodeGroup,
  getDefaultNodeGroupDiskConfig,
  K8sDefaultConfiguration,
  LocalOpenStackFlavor,
  getNodeGroupProfileLabel,
  K8sNodeGroupType,
  meetsWorkerMinimums,
  runsWorkloads,
  servesStorage,
} from './k8s-types';
import { K8sFlavorSelectionTable } from './K8sFlavorSelectionTable';

interface NodeGroupCardProps {
  nodeGroup: DatacenterNodeGroup;
  index: number;
  datacenterName: string;
  offeringUuid?: string;
  onUpdate: (updates: Partial<DatacenterNodeGroup>) => void;
  onRemove: () => void;
  canRemove: boolean;
  defaultConfigs?: K8sDefaultConfiguration;
  // On sites the provider fixed: the flavors every site has.
  commonFlavors?: CommonFlavorSource;
  // The group is deployed on every site at once.
  allSites?: boolean;
}

const getNodeProfileOptions = () =>
  (['worker', 'storage', 'combined'] as const).map((value) => ({
    value,
    label: getNodeGroupProfileLabel(value),
  }));

const getProfileBadge = (type: K8sNodeGroupType) =>
  ({
    worker: translate('Worker'),
    storage: translate('Storage'),
    combined: translate('Worker + storage'),
  })[type] ?? type;

const getProfileHelp = (type: K8sNodeGroupType) =>
  ({
    worker: translate('Runs application pods and services only'),
    storage: translate('Serves Longhorn distributed storage only'),
    combined: translate(
      'Runs application pods and serves Longhorn storage on the same nodes',
    ),
  })[type];

export const K8sNodeGroupCard: React.FC<NodeGroupCardProps> = ({
  nodeGroup,
  index,
  datacenterName,
  offeringUuid,
  onUpdate,
  onRemove,
  canRemove,
  defaultConfigs,
  commonFlavors,
  allSites,
}) => {
  const isStorageGroup = servesStorage(nodeGroup.type);
  const selectedFlavor = nodeGroup.openstack_flavor;

  const handleFlavorSelect = (flavor: LocalOpenStackFlavor) => {
    onUpdate({ openstack_flavor: flavor });
  };

  const handleProfileChange = (newType: K8sNodeGroupType) => {
    const newDiskConfig = getDefaultNodeGroupDiskConfig(
      newType,
      defaultConfigs,
    );

    // A flavor picked for storage nodes may be too small for workers, which
    // the flavor picker would not have offered.
    const keepsFlavor =
      !runsWorkloads(newType) ||
      !nodeGroup.openstack_flavor ||
      meetsWorkerMinimums(nodeGroup.openstack_flavor, defaultConfigs);

    onUpdate({
      type: newType,
      disk_config: newDiskConfig,
      ...(keepsFlavor ? {} : { openstack_flavor: undefined }),
    });
  };

  const handleNodeCountChange = (
    event: React.ChangeEvent<HTMLInputElement> | string,
  ) => {
    const v = typeof event === 'object' ? event.target.value : event;
    const nodeCount = Math.max(1, parseInt(v) || 1);
    onUpdate({ node_count: nodeCount });
  };

  const handleDiskConfigChange = (
    field: keyof DatacenterNodeGroup['disk_config'],
    value: number,
  ) => {
    onUpdate({
      disk_config: {
        ...nodeGroup.disk_config,
        [field]: Math.max(field === 'system_disk_size_gb' ? 20 : 10, value),
      },
    });
  };

  return (
    <div className={index > 0 ? 'pt-4 border-t border-t-secondary' : undefined}>
      <div className="flex items-center self-stretch gap-3 h-[32px] mb-4">
        <h6 className="text-secondary mb-0">
          {translate('Node group #{n}', { n: index + 1 })}
        </h6>
        <Badge
          variant={isStorageGroup ? 'warning' : 'neutral'}
          size="sm"
          shape="pill"
          tone="outline"
        >
          {getProfileBadge(nodeGroup.type)}
        </Badge>
        {canRemove && (
          <BaseButton
            tooltip={translate('Remove')}
            variant="danger"
            onClick={onRemove}
            iconNode={<TrashIcon weight="bold" />}
            size="sm"
          />
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-5">
        {/* Node Group Profile Selection */}
        <div className="sm:col-span-2 md:col-span-1">
          <FormGroup
            label={translate('Node group profile')}
            required
            help={getProfileHelp(nodeGroup.type)}
            helpEnd
            space={4}
          >
            <SelectField
              input={{
                value: nodeGroup.type,
                onChange: handleProfileChange,
                onBlur: () => {},
              }}
              options={getNodeProfileOptions()}
              simpleValue
            />
          </FormGroup>
        </div>

        {/* OpenStack Flavor Selection */}
        <div>
          <FormGroup label={translate('OpenStack flavor')} required space={4}>
            <K8sFlavorSelectionTable
              offeringUuid={offeringUuid}
              selectedFlavor={selectedFlavor}
              onFlavorSelect={handleFlavorSelect}
              nodeGroupType={nodeGroup.type}
              datacenterName={datacenterName}
              minimalSettings={defaultConfigs}
              commonFlavors={commonFlavors}
              allSites={allSites}
            />
          </FormGroup>
        </div>

        {/* Node Count */}
        <div>
          <FormGroup
            label={translate('Number of nodes')}
            required
            help={translate('Number of {type} nodes in this group', {
              type: nodeGroup.type,
            })}
            helpEnd
            space={4}
          >
            <BaseNumberField
              value={nodeGroup.node_count}
              onChange={handleNodeCountChange as any}
              min={1}
              max={20}
            />
          </FormGroup>
        </div>
      </div>

      {/* Disk Configuration */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-5">
        <div>
          <FormGroup
            label={translate('System disk')}
            help={translate('Operating system and kubernetes components')}
            helpEnd
            space={4}
          >
            <BaseInputField
              type="number"
              value={nodeGroup.disk_config.system_disk_size_gb}
              disabled
              readOnly
            />
          </FormGroup>
        </div>

        <div>
          <FormGroup
            label={translate('Data disk')}
            help={
              runsWorkloads(nodeGroup.type)
                ? translate('Application data and container storage')
                : translate('Local storage cache and temporary data')
            }
            helpEnd
            space={4}
          >
            <BaseNumberField
              value={nodeGroup.disk_config.data_disk_size_gb}
              onChange={(value: any) => {
                const v =
                  typeof value === 'object' ? value.target.value : value;
                handleDiskConfigChange('data_disk_size_gb', parseInt(v) || 10);
              }}
              min={10}
              max={10000}
            />
          </FormGroup>
        </div>

        {/* Virtual SAN Disk (only for storage groups) */}
        {isStorageGroup && (
          <div>
            <FormGroup
              label={translate('Virtual SAN Disk')}
              help={translate(
                'Distributed storage pool for cluster persistence',
              )}
              helpEnd
              space={4}
            >
              <BaseNumberField
                value={nodeGroup.disk_config.virtual_san_disk_size_gb || 500}
                onChange={(value: any) => {
                  const v =
                    typeof value === 'object' ? value.target.value : value;
                  handleDiskConfigChange(
                    'virtual_san_disk_size_gb',
                    parseInt(v) || 500,
                  );
                }}
                min={100}
                max={50000}
              />
            </FormGroup>
          </div>
        )}
      </div>
    </div>
  );
};
