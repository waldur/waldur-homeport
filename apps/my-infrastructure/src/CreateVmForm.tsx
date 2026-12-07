import { RocketLaunchIcon } from '@phosphor-icons/react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  marketplaceOrdersCreate,
  OpenStackInstanceCreateOrderAttributes,
  Project,
  PublicOfferingDetails,
  Resource,
} from 'waldur-js-client';
import { showSuccess } from 'waldur-notifications';
import { useManagedMutation } from 'waldur-shell';
import {
  BaseButton,
  Card,
  CardContent,
  CardFooter,
  FormField,
  FormLabel,
  FormText,
  Input,
  LoadingSpinner,
  Select,
} from 'waldur-ui';

import { nameList } from './approval';
import { approvalRuleText, sizeHint } from './createVmText';
import { formatGb, formatSize, useFormatMoney } from './format';
import { portalSshKeysUrl } from './links';
import { ownPlanPrice, quotaImpact } from './pricing';
import {
  useApprovalRules,
  useCreateVmOptions,
  useInstanceOffering,
} from './queries';
import { navigate, requestedVmHref, sectionHref } from './router';

interface Choice {
  value: string;
  label: string;
}

/**
 * One of a fixed list, as waldur-ui's Select: not searchable and not
 * clearable, like the browser's own list it replaces. Inside a FormField it
 * takes the field's id, so the label points at it.
 */
const ChoiceSelect = ({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Choice[];
}) => (
  <Select
    isSearchable={false}
    isClearable={false}
    value={options.find((option) => option.value === value) ?? null}
    onChange={(option: Choice | null) => onChange(option?.value ?? '')}
    options={options}
  />
);

/** 20 GB, the smallest system disk offered when neither image nor flavor asks for more. */
const MIN_SYSTEM_VOLUME_MB = 20 * 1024;

/**
 * The plan to order on, if the offering has one of its own. A tenant's VM
 * offering is private and is ordered without a plan, as the portal's own VM
 * form does; its public details list the parent tenant offering's plans,
 * which the backend refuses for it ("This plan is not available for selected
 * offering").
 */
const ownPlanUrl = (offering: Pick<PublicOfferingDetails, 'uuid' | 'plans'>) =>
  offering.plans?.find((plan) => plan.url?.includes(`/${offering.uuid}/`))?.url;

/**
 * The few choices a person makes to get a VM: a name, a size, an operating
 * system, the network and their SSH key. Everything else the portal's full
 * order form asks for takes the tenant's defaults: the "default" security
 * group, a system disk as large as the image and size need, no data disk.
 * Under the hood this is a marketplace order on the tenant's instance
 * offering; the person only sees "provisioning". A project with several
 * compute quotas asks which one first: sizes, images and networks are the
 * quota's own.
 */
export const CreateVmForm = ({
  project,
  tenants,
  onCancel,
}: {
  project: Project;
  tenants: Resource[];
  onCancel: () => void;
}) => {
  const [tenantUuid, setTenantUuid] = useState(tenants[0]?.uuid);
  const tenant = tenants.find((item) => item.uuid === tenantUuid);
  const offering = useInstanceOffering(tenant);
  const options = useCreateVmOptions(offering.data?.scope_uuid);
  const [name, setName] = useState('');
  const [flavorUrl, setFlavorUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [subnetUrl, setSubnetUrl] = useState('');
  const [keyUrl, setKeyUrl] = useState('');

  // Preselect the first of each list once it arrives.
  useEffect(() => {
    if (!options.data) return;
    setFlavorUrl((value) => value || options.data.flavors[0]?.url || '');
    setImageUrl((value) => value || options.data.images[0]?.url || '');
    setSubnetUrl((value) => value || options.data.subnets[0]?.url || '');
    setKeyUrl((value) => value || options.data.keys[0]?.url || '');
  }, [options.data]);

  // Another quota has other sizes, images and networks: choose again.
  const selectTenant = (uuid: string) => {
    setTenantUuid(uuid);
    setFlavorUrl('');
    setImageUrl('');
    setSubnetUrl('');
  };

  const flavor = options.data?.flavors.find((item) => item.url === flavorUrl);
  const image = options.data?.images.find((item) => item.url === imageUrl);
  const rules = useApprovalRules(project);
  const approvers = rules.data
    ? nameList(
        rules.data.approverNames,
        translate('or'),
        translate('and {count} more'),
      )
    : '';
  const impact = flavor ? quotaImpact(tenant, flavor) : undefined;
  const price = offering.data ? ownPlanPrice(offering.data) : undefined;
  const formatMoney = useFormatMoney();

  const systemVolumeSize = useMemo(
    () =>
      Math.max(MIN_SYSTEM_VOLUME_MB, flavor?.disk ?? 0, image?.min_disk ?? 0),
    [flavor, image],
  );

  const create = useManagedMutation({
    mutationFn: () => {
      const attributes: OpenStackInstanceCreateOrderAttributes = {
        name: name.trim(),
        flavor: flavorUrl,
        image: imageUrl,
        ports: [{ subnet: subnetUrl }],
        system_volume_size: systemVolumeSize,
        security_groups: options.data.defaultSecurityGroups.map((group) => ({
          url: group.url,
        })),
        ssh_public_key: keyUrl || undefined,
      };
      return marketplaceOrdersCreate({
        body: {
          offering: offering.data.url,
          project: project.url,
          plan: ownPlanUrl(offering.data),
          attributes,
          accepting_terms_of_service: true,
        },
      });
    },
    // No invalidateQueries: the query client refetches this app's queries
    // after every change (main.tsx), and waiting for all of them here held the
    // form open for seconds before it moved on.
    closeModal: false,
    errorMessage: translate('Could not create the virtual machine.'),
    // Say what actually happened: the order's state is the backend's answer,
    // whatever the form expected.
    onSuccess: (response) => {
      const order = response.data;
      const vmName = name.trim();
      if (order?.state?.startsWith('pending')) {
        showSuccess(
          translate('{name} is waiting for approval', { name: vmName }),
          approvers
            ? translate(
                '{names} can approve it. Nothing is created until then.',
                {
                  names: approvers,
                },
              )
            : translate('Nothing is created until it is approved.'),
        );
        navigate(
          order.marketplace_resource_uuid
            ? requestedVmHref(project.uuid, order.marketplace_resource_uuid)
            : sectionHref(project.uuid, 'vms'),
        );
      } else {
        showSuccess(translate('{name} is being created.', { name: vmName }));
        navigate(sectionHref(project.uuid, 'vms'));
      }
    },
  });

  const missing =
    offering.isSuccess && !offering.data
      ? translate(
          'VMs cannot be created on this compute quota. Ask your service provider.',
        )
      : !options.data
        ? null
        : !options.data.flavors.length
          ? translate(
              'There are no sizes to choose from in this compute quota.',
            )
          : !options.data.images.length
            ? translate('There are no operating system images in this quota.')
            : !options.data.subnets.length
              ? translate('This compute quota has no network to connect to.')
              : null;

  const canSubmit =
    !!offering.data &&
    impact?.fits !== false &&
    !!name.trim() &&
    !!flavorUrl &&
    !!imageUrl &&
    !!subnetUrl &&
    !missing;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (canSubmit) create.mutate(undefined);
  };

  return (
    <Card asChild>
      <form onSubmit={submit}>
        {/* The page is titled "New virtual machine": the card needs none. */}
        <CardContent className="flex flex-col gap-4 pt-6">
          {tenants.length > 1 ? (
            <FormField controlId="vm-quota" className="md:w-1/2 md:pr-2.5">
              <FormLabel required>{translate('Compute quota')}</FormLabel>
              <ChoiceSelect
                value={tenantUuid}
                onChange={selectTenant}
                options={tenants.map((item) => ({
                  value: item.uuid,
                  label: item.name,
                }))}
              />
            </FormField>
          ) : null}
          {offering.isLoading || (offering.data && options.isLoading) ? (
            <LoadingSpinner />
          ) : offering.isError || options.isError ? (
            <FormText variant="danger">
              {translate('Could not load the choices for a new VM.')}
            </FormText>
          ) : !offering.data || !options.data ? null : (
            <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
              <FormField controlId="vm-name">
                <FormLabel required>{translate('Name')}</FormLabel>
                <Input
                  value={name}
                  placeholder={translate('e.g. app-vm-03')}
                  onChange={(event) => setName(event.target.value)}
                  autoFocus
                />
              </FormField>
              <FormField controlId="vm-size">
                <FormLabel required>{translate('Size')}</FormLabel>
                <ChoiceSelect
                  value={flavorUrl}
                  onChange={setFlavorUrl}
                  options={options.data.flavors.map((item) => ({
                    value: item.url,
                    label: `${item.name} · ${formatSize(item.cores, item.ram)}`,
                  }))}
                />
                {flavor ? (
                  <FormText
                    variant={impact?.fits === false ? 'danger' : undefined}
                  >
                    {sizeHint({
                      impact,
                      quotaName: tenant?.name,
                      price: price
                        ? {
                            amount: formatMoney(price.amount),
                            unit: price.unit,
                          }
                        : undefined,
                    })}
                  </FormText>
                ) : null}
              </FormField>
              <FormField controlId="vm-image">
                <FormLabel required>{translate('Operating system')}</FormLabel>
                <ChoiceSelect
                  value={imageUrl}
                  onChange={setImageUrl}
                  options={options.data.images.map((item) => ({
                    value: item.url,
                    label: item.name,
                  }))}
                />
                <FormText>
                  {translate('System disk: {size}', {
                    size: formatGb(systemVolumeSize),
                  })}
                </FormText>
              </FormField>
              <FormField controlId="vm-network">
                <FormLabel required>{translate('Network')}</FormLabel>
                <ChoiceSelect
                  value={subnetUrl}
                  onChange={setSubnetUrl}
                  options={options.data.subnets.map((item) => ({
                    value: item.url,
                    label: item.cidr
                      ? `${item.name} (${item.cidr})`
                      : item.name,
                  }))}
                />
              </FormField>
              <FormField controlId="vm-key">
                <FormLabel>{translate('SSH key')}</FormLabel>
                <ChoiceSelect
                  value={keyUrl}
                  onChange={setKeyUrl}
                  options={[
                    { value: '', label: translate('No key') },
                    ...options.data.keys.map((item) => ({
                      value: item.url,
                      label: item.name || item.fingerprint_md5,
                    })),
                  ]}
                />
                <FormText>
                  <a
                    className="text-brand hover:underline"
                    href={portalSshKeysUrl()}
                  >
                    {translate('Add an SSH key in your profile')}
                  </a>
                </FormText>
              </FormField>
            </div>
          )}
          {missing ? <FormText variant="danger">{missing}</FormText> : null}
        </CardContent>
        <CardFooter className="flex flex-wrap items-center justify-end gap-2">
          {rules.data ? (
            <p className="mr-auto text-sm text-tertiary">
              {approvalRuleText({
                skipsApproval: rules.data.skipsApproval,
                approvers,
                projectName: project.name,
              })}
            </p>
          ) : null}
          <BaseButton
            variant="tertiary"
            label={translate('Cancel')}
            onClick={onCancel}
          />
          <BaseButton
            type="submit"
            variant="primary"
            iconNode={<RocketLaunchIcon weight="bold" />}
            label={translate('Create')}
            pending={create.isPending}
            disabled={!canSubmit}
            disabledReason={
              missing ??
              (impact?.fits === false
                ? translate('This size does not fit in the compute quota.')
                : translate('Give the virtual machine a name to create it.'))
            }
          />
        </CardFooter>
      </form>
    </Card>
  );
};
