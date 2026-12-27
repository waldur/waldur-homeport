import { useRouter } from '@uirouter/react';
import { debounce } from 'es-toolkit';
import { FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Form, useForm, useFormState } from 'react-final-form';
import { useDispatch, useSelector } from 'react-redux';
import { Project } from 'waldur-js-client';

import { FilterBox } from '@/form/FilterBox';
import { translate } from '@/i18n';
import { setMarketplaceFilter } from '@/marketplace/landing/filter/store/actions';
import { OrganizationAutocomplete } from '@/marketplace/orders/OrganizationAutocomplete';
import { ProjectAutocomplete } from '@/marketplace/resources/list/ProjectAutocomplete';
import { ModalDialog } from '@/modal/ModalDialog';
import { useCustomer, useProject } from '@/workspace/hooks';
import { getResource } from '@/workspace/selectors';
import { Customer } from '@/workspace/types';

import { sidebarResourcesFilterSelector } from '../resources-filter/utils';

import { DataLoader } from './DataLoader';

interface MarketplacePopupProps {
  resolve?: {
    organization?: Customer;
    project?: Project;
    categoryUuid?: string;
  };
}

interface FormData {
  organization?: Pick<Customer, 'name' | 'uuid' | 'abbreviation'>;
  project?: Pick<
    Project,
    'name' | 'uuid' | 'url' | 'customer_uuid' | 'is_industry'
  >;
}

const MarketplacePopupForm: FC<{
  categoryUuid?: string;
  /** What the page is about, unless the caller has set the project itself. */
  pageContext?: FormData;
}> = ({ categoryUuid, pageContext }) => {
  const [filter, setFilter] = useState('');
  const dispatch = useDispatch();
  const form = useForm();
  const { values } = useFormState<FormData>();

  const organization = values?.organization;
  const project = values?.project;
  const organizationUuid = organization?.uuid;
  const projectCustomerUuid = project?.customer_uuid;

  // Clear project filter if organization is cleared or changed. A project
  // that came without its organization stays.
  const hadOrganization = useRef(false);
  // A stored filter read back from the URL has a project without its
  // organization's id, which is dropped here and not by the user.
  const isPrefillDropped = useRef(false);
  useEffect(() => {
    const wasCleared = hadOrganization.current && !organization;
    hadOrganization.current = Boolean(organization);
    if (!project) return;
    if (
      wasCleared ||
      (organization && organizationUuid !== projectCustomerUuid)
    ) {
      const { initialValues: initial } = form.getState();
      isPrefillDropped.current =
        organizationUuid === initial?.organization?.uuid &&
        project.uuid === initial?.project?.uuid;
      form.change('project', undefined);
    }
  }, [organizationUuid, projectCustomerUuid, project, organization, form]);

  // The page may still be loading its resource when the dialog opens. Take its
  // project then, but never over something the user has selected meanwhile.
  const hasPageContext = useRef(Boolean(pageContext));
  useEffect(() => {
    if (!pageContext || hasPageContext.current) return;
    hasPageContext.current = true;
    const { values: selected, initialValues: initial } = form.getState();
    const untouchedProject = isPrefillDropped.current
      ? undefined
      : initial?.project?.uuid;
    if (
      selected.organization?.uuid === initial?.organization?.uuid &&
      selected.project?.uuid === untouchedProject
    ) {
      form.initialize(pageContext);
    }
  }, [pageContext, form]);

  useEffect(() => {
    dispatch(
      setMarketplaceFilter({
        name: 'organization',
        value: organization,
      }),
    );
    dispatch(setMarketplaceFilter({ name: 'project', value: project }));
  }, [organization, project, dispatch]);

  const applyQuery = useCallback(
    debounce((value) => {
      setFilter(String(value).trim());
    }, 500),
    [],
  );

  return (
    <ModalDialog
      title={translate('Add resource')}
      subtitle={translate(
        'Select an organization and project, then choose a category, an offering, and follow the prompts',
      )}
      headerClassName="pb-3"
      bodyClassName="p-0 pb-3"
    >
      <div className="px-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-3 mb-3">
          <div className="mb-3 lg:mb-0">
            <OrganizationAutocomplete
              placeholder={translate('Select an organization')}
            />
          </div>
          <div>
            <ProjectAutocomplete
              customer_uuid={values?.organization?.uuid}
              isDisabled={!values?.organization?.uuid}
              placeholder={translate('Select a project')}
            />
          </div>
        </div>
        <div className="mb-3">
          <FilterBox
            id="marketplaces-selector-search-box"
            type="search"
            placeholder={translate('Search an offering')}
            onChange={(e) => applyQuery(e.target.value)}
            autoFocus
          />
        </div>
      </div>
      <div className="border-b border-secondary mx-6" />
      <DataLoader
        filter={filter}
        customer={values?.organization}
        project={values?.project}
        categoryUuid={categoryUuid}
      />
    </ModalDialog>
  );
};

/** The organization and project of the page the dialog is opened from. */
const usePageContext = (): FormData | null => {
  const router = useRouter();
  const customer = useCustomer();
  const project = useProject();
  // Set by a resource's page, and cleared when it is left.
  const resource = useSelector(getResource);

  return useMemo(() => {
    if (resource?.project_uuid) {
      return {
        organization: {
          uuid: resource.customer_uuid,
          name: resource.customer_name,
          abbreviation: resource.customer_abbreviation,
        },
        project: {
          uuid: resource.project_uuid,
          name: resource.project_name,
          url: resource.project,
          customer_uuid: resource.customer_uuid,
          is_industry: undefined,
        },
      };
    }
    // The workspace keeps the last project after its page is left.
    const { current, params } = router.globals;
    const isProjectPage =
      // project.dashboard, project-users, … but not the list of projects.
      /^project([.-]|$)/.test(current?.name ?? '') &&
      params?.uuid === project?.uuid;
    if (!isProjectPage || !customer) return null;
    // Without `url`: the order form takes an organization that has one as
    // complete, and the workspace's lacks its payment profiles.
    const { uuid, name, abbreviation } = customer;
    return { organization: { uuid, name, abbreviation }, project };
  }, [router, customer, project, resource]);
};

export const MarketplacePopup: FC<MarketplacePopupProps> = (props) => {
  const sidebarResourcesFilters = useSelector(sidebarResourcesFilterSelector);
  const pageContext = usePageContext();
  // As on opening: the page refreshes its resource behind the dialog.
  const [initialPageContext] = useState(pageContext);
  const hasCallerContext = Boolean(
    props.resolve?.organization || props.resolve?.project,
  );

  const initialValues = useMemo(() => {
    const preferredFilter =
      props.resolve?.organization || props.resolve?.project
        ? props.resolve
        : (initialPageContext ?? sidebarResourcesFilters);

    return {
      organization: preferredFilter?.organization,
      project: preferredFilter?.project,
    };
  }, [props.resolve, initialPageContext, sidebarResourcesFilters]);

  return (
    <Form<FormData>
      onSubmit={() => {}}
      initialValues={initialValues}
      render={() => (
        <MarketplacePopupForm
          categoryUuid={props.resolve?.categoryUuid}
          pageContext={hasCallerContext ? null : pageContext}
        />
      )}
    />
  );
};
