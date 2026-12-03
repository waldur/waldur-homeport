import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import { projectsList } from 'waldur-js-client';
import { WizardModal, WizardStepProps } from 'waldur-wizard';

import { ProjectCustomer } from './config';
import { AffiliationGroup } from './groups/AffiliationGroup';
import { NameGroup } from './groups/NameGroup';
import { OrganizationGroup } from './groups/OrganizationGroup';
import { ScienceDomainGroup } from './groups/ScienceDomainGroup';
import {
  CreditGroup,
  DescriptionGroup,
  EndDateGroup,
  ImageGroup,
  IndustryGroup,
  KindGroup,
  OecdCodeGroup,
  SlugGroup,
  StartDateGroup,
} from './groups/SimpleGroups';
import { TypeGroup } from './groups/TypeGroup';

/** An organisation's projects, for the name's uniqueness hint. */
const fetchCustomerProjects = (customerUuid: string) =>
  getAllPages((page) =>
    projectsList({
      query: {
        customer: [customerUuid],
        field: ['uuid', 'url', 'name', 'end_date', 'image', 'resources_count'],
        o: ['name'],
        page,
        page_size: MAX_PAGE_SIZE,
      },
    }),
  );

export const Step1ProjectInfo: FC<WizardStepProps> = (props) => {
  const initialCustomer = props.data.initialCustomer as ProjectCustomer;
  const selectedCustomer = props.data.selectedCustomer as ProjectCustomer;
  const setSelectedCustomer = props.data.setSelectedCustomer as (
    customer: ProjectCustomer,
  ) => void;

  const {
    data: projects,
    isLoading,
    error,
    refetch: refetchProjects,
  } = useQuery({
    queryKey: ['CustomerProjects', selectedCustomer?.uuid],
    queryFn: () =>
      !selectedCustomer
        ? null
        : selectedCustomer?.projects
          ? Promise.resolve(selectedCustomer.projects)
          : fetchCustomerProjects(selectedCustomer.uuid),
    staleTime: 5 * 60_000,
  });

  const customer = useMemo(() => {
    const _customer = selectedCustomer || initialCustomer || {};
    return _customer ? { ..._customer, projects } : undefined;
  }, [selectedCustomer, projects, initialCustomer]);

  return (
    <WizardModal {...props} loading={isLoading}>
      <OrganizationGroup
        onChange={setSelectedCustomer}
        isDisabled={!!initialCustomer}
      />
      <NameGroup
        customer={customer}
        loading={isLoading}
        error={error}
        refetch={refetchProjects}
      />
      <SlugGroup customer={customer as ProjectCustomer} />
      <DescriptionGroup />
      <IndustryGroup />
      <OecdCodeGroup />
      <ScienceDomainGroup />
      <AffiliationGroup customer={customer as ProjectCustomer} />
      <KindGroup />
      <TypeGroup />
      <StartDateGroup />
      <EndDateGroup />
      <CreditGroup customer={props.values?.customer} />
      <ImageGroup />
    </WizardModal>
  );
};
