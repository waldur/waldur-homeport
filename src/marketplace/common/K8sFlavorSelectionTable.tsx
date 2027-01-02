import { CheckIcon, XIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import React, { useMemo, useRef, useState } from 'react';
import { Form } from 'react-final-form';
import { OpenStackFlavor, openstackFlavorsList } from 'waldur-js-client';

import { InPlaceDialog } from 'waldur-marketplace';
import { HelpIcon, buttonVariants, cn } from 'waldur-ui';

import { UI_STALE_TIME } from '@/core/constants';
import { formatFilesize } from '@/core/utils';
import { required } from '@/core/validators';
import { FilterBox } from '@/form/FilterBox';
import { SubmitButton } from '@/form/SubmitButton';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { createClientPaginatedFetcher, createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';

import {
  CommonFlavorSource,
  LocalOpenStackFlavor,
  K8sDefaultConfiguration,
  filterCommonFlavors,
  K8sNodeGroupType,
  formatWorkerRequirements,
  getNodeGroupProfileLabel,
  runsWorkloads,
} from './k8s-types';

interface K8sFlavorSelectionTableProps {
  offeringUuid: string;
  selectedFlavor?: LocalOpenStackFlavor;
  onFlavorSelect: (flavor: LocalOpenStackFlavor) => void;
  nodeGroupType: K8sNodeGroupType;
  datacenterName: string;
  minimalSettings?: K8sDefaultConfiguration;
  // On sites the provider fixed: the flavors every site has, listed instead
  // of the offering's own. Rows carry the first site's flavor UUID.
  commonFlavors?: CommonFlavorSource;
  // The flavor is used on every site at once.
  allSites?: boolean;
}

interface FlavorSelectionModalProps extends K8sFlavorSelectionTableProps {
  onHide: () => void;
}

const FlavorSelectionModal: React.FC<FlavorSelectionModalProps> = ({
  offeringUuid,
  selectedFlavor,
  onFlavorSelect,
  nodeGroupType,
  datacenterName,
  minimalSettings,
  commonFlavors,
  allSites,
  onHide,
}) => {
  // Kept from when the picker opened: a new object would reset the form, and
  // the flavor just picked, whenever the form around it renders again.
  const [initialValues] = useState(() =>
    selectedFlavor
      ? {
          flavor: {
            uuid: selectedFlavor.uuid,
            name: selectedFlavor.name,
            cores: selectedFlavor.vcpus,
            ram: selectedFlavor.ram,
            disk: selectedFlavor.disk,
          } as OpenStackFlavor,
        }
      : undefined,
  );
  const [query, setQuery] = useState('');

  // Common flavors are already in memory: filtered here by the worker
  // minimums, which the server applies to the offering's own flavors.
  const commonRows = useMemo(
    () =>
      commonFlavors
        ? filterCommonFlavors(
            commonFlavors.flavors,
            nodeGroupType,
            minimalSettings,
          ).map((flavor) => ({
            uuid: flavor.sites[0]?.flavor_uuid,
            name: flavor.name,
            cores: flavor.cores,
            ram: flavor.ram,
            disk: flavor.disk,
          }))
        : undefined,
    [commonFlavors, nodeGroupType, minimalSettings],
  );

  // Build filter with server-side filtering for minimal requirements
  const filter = useMemo(() => {
    if (commonRows) {
      return { name: query || undefined };
    }
    const baseFilter: Record<string, unknown> = {
      offering_uuid: offeringUuid,
      name: query || undefined,
    };

    // Apply minimal requirements filter for worker nodes
    if (runsWorkloads(nodeGroupType) && minimalSettings) {
      if (minimalSettings.minimal_worker_vcpus) {
        baseFilter.cores__gte = minimalSettings.minimal_worker_vcpus;
      }
      if (minimalSettings.minimal_worker_ram_gb) {
        // Convert GB to MB for the API
        baseFilter.ram__gte = minimalSettings.minimal_worker_ram_gb * 1024;
      }
      if (minimalSettings.maximal_worker_vcpus) {
        baseFilter.cores__lte = minimalSettings.maximal_worker_vcpus;
      }
      if (minimalSettings.maximal_worker_ram_gb) {
        baseFilter.ram__lte = minimalSettings.maximal_worker_ram_gb * 1024;
      }
    }

    return baseFilter;
  }, [commonRows, offeringUuid, query, nodeGroupType, minimalSettings]);

  const tableProps = useTable({
    // The source names the offering, option and topology the sites belong
    // to; worker and storage groups list different common flavors.
    table: commonRows
      ? `k8s-common-flavor-selection-${commonFlavors.key}-${nodeGroupType}`
      : `k8s-flavor-selection-${offeringUuid}`,
    fetchData: commonRows
      ? createClientPaginatedFetcher(commonRows, { queryField: 'name' })
      : createFetcher(openstackFlavorsList),
    filter,
    staleTime: commonRows ? undefined : UI_STALE_TIME,
  });

  const handleConfirmSelection = (formData) => {
    if (!formData.flavor) return;
    const flavor = formData.flavor as OpenStackFlavor;
    const localFlavor: LocalOpenStackFlavor = {
      uuid: flavor.uuid,
      name: flavor.name,
      vcpus: flavor.cores || 0,
      ram: flavor.ram || 0,
      disk: flavor.disk || 0,
    };
    onFlavorSelect(localFlavor);
    onHide();
  };

  const workerRequirements = runsWorkloads(nodeGroupType)
    ? formatWorkerRequirements(minimalSettings)
    : null;

  return (
    <Form onSubmit={handleConfirmSelection} initialValues={initialValues}>
      {({ handleSubmit, invalid, submitting }) => (
        // handleSubmit keeps the event from the form the picker sits in.
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              allSites
                ? translate('Select OpenStack flavor: {profile}, all sites', {
                    profile: getNodeGroupProfileLabel(nodeGroupType),
                  })
                : translate(
                    'Select OpenStack flavor: {profile}, {datacenter}',
                    {
                      profile: getNodeGroupProfileLabel(nodeGroupType),
                      datacenter: datacenterName,
                    },
                  )
            }
            subtitle={
              workerRequirements && (
                <span className="text-quaternary">
                  {translate('Worker requirements: {requirements}', {
                    requirements: workerRequirements,
                  })}
                </span>
              )
            }
            footer={
              <>
                <CloseDialogButton className="w-[125px]" />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Select flavor')}
                  iconNode={<CheckIcon weight="bold" />}
                  iconOnLeft
                />
              </>
            }
            bodyClassName="h-[500px]"
          >
            <div className="mb-2.5">
              <FilterBox
                type="search"
                placeholder={translate('Search flavors...')}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <Table
              {...tableProps}
              columns={[
                {
                  title: translate('Flavor'),
                  render: ({ row }) => <strong>{row.name}</strong>,
                },
                {
                  title: translate('vCPUs'),
                  render: ({ row }) => row.cores || 0,
                  orderField: 'cores',
                },
                {
                  title: translate('RAM'),
                  render: ({ row }) => formatFilesize(row.ram || 0),
                  orderField: 'ram',
                },
              ]}
              verboseName={translate('flavors')}
              hasActionBar={false}
              cardBordered={false}
              fullWidth
              minHeight="auto"
              fieldType="radio"
              fieldName="flavor"
              validate={required}
            />
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};

/**
 * Shows the flavor of a node group and opens the picker in place: the options
 * form may itself be in the app's one dialog, which openDialog would replace.
 */
export const K8sFlavorSelectionTable: React.FC<K8sFlavorSelectionTableProps> = (
  props,
) => {
  const { offeringUuid, selectedFlavor, onFlavorSelect } = props;
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="grid">
      <button
        ref={buttonRef}
        type="button"
        className={cn(
          buttonVariants({ variant: 'text-primary', size: 'lg' }),
          'ellipsis justify-start gap-1.5',
        )}
        onClick={() => setOpen(true)}
        disabled={!offeringUuid}
      >
        <span className="ellipsis">
          {selectedFlavor ? selectedFlavor.name : translate('Select...')}
        </span>
        {selectedFlavor ? (
          <HelpIcon
            label={
              <div className="text-start">
                <span className="block">vCPUs: {selectedFlavor.vcpus}</span>
                <span>RAM: {formatFilesize(selectedFlavor.ram)}</span>
              </div>
            }
          />
        ) : null}
        {selectedFlavor ? (
          <XIcon
            weight="bold"
            size={16}
            className="text-quinary hover:text-quaternary cursor-pointer ms-auto"
            onClick={(e) => {
              e.stopPropagation();
              onFlavorSelect(null);
            }}
          />
        ) : (
          <MagnifyingGlassIcon
            weight="bold"
            size={16}
            className="text-quinary ms-auto"
          />
        )}
      </button>
      <InPlaceDialog
        open={open}
        onHide={() => setOpen(false)}
        buttonRef={buttonRef}
      >
        <FlavorSelectionModal {...props} onHide={() => setOpen(false)} />
      </InPlaceDialog>
    </div>
  );
};
