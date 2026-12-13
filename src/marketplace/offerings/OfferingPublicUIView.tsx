import { useQuery } from '@tanstack/react-query';
import { UIView, useCurrentStateAndParams, useRouter } from '@uirouter/react';
import { useMemo } from 'react';
import {
  customersList,
  marketplaceCategoriesRetrieve,
  marketplaceOfferingTermsOfServiceList,
  marketplacePublicOfferingsRetrieve,
  Offering,
  proposalMyRequestedResourcesCount,
} from 'waldur-js-client';

import { useBreadcrumbs } from 'waldur-ui';

import { isAuthenticated } from '@/auth/AuthService';
import { fetchResultCount } from '@/core/api';
import { UI_STALE_TIME } from '@/core/constants';
import { lazyComponent } from '@/core/lazyComponent';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import {
  getFilledSections,
  hasOfferingReferenceData,
  SECTION_TAB_PREFIX,
  splitSections,
} from '@/marketplace/offerings/details/offeringSections';
import { LayoutSlot } from '@/navigation/slots';
import { PageBarTab } from '@/navigation/types';
import { usePageTabsTransmitter } from '@/navigation/usePageTabsTransmitter';
import { canSeeBillingInCustomerProjects } from '@/permissions/projectBillingVisibility';
import { useUser } from '@/workspace/hooks';

import { isProposalRequestEnabled } from '../serviceAccessMode';
import { Category } from '../types';

import { PUBLIC_OFFERING_DATA_QUERY_KEY } from './constants';
import { OfferingViewHero } from './OfferingViewHero';
import { getPublicOfferingBreadcrumbItems } from './utils';

const OfferingResourceRequests = lazyComponent(() =>
  import('@/proposals/requests/OfferingResourceRequests').then((module) => ({
    default: module.OfferingResourceRequests,
  })),
);

const PublicOfferingInfo = lazyComponent(() =>
  import('./details/PublicOfferingInfo').then((module) => ({
    default: module.PublicOfferingInfo,
  })),
);
const PublicOfferingSectionTab = lazyComponent(() =>
  import('./details/PublicOfferingSectionTab').then((module) => ({
    default: module.PublicOfferingSectionTab,
  })),
);
const PublicOfferingComponents = lazyComponent(() =>
  import('./details/PublicOfferingComponents').then((module) => ({
    default: module.PublicOfferingComponents,
  })),
);
const PublicOfferingImages = lazyComponent(() =>
  import('./details/PublicOfferingImages').then((module) => ({
    default: module.PublicOfferingImages,
  })),
);
const PublicOfferingGettingStarted = lazyComponent(() =>
  import('./details/PublicOfferingGettingStarted').then((module) => ({
    default: module.PublicOfferingGettingStarted,
  })),
);
const PublicOfferingPricing = lazyComponent(() =>
  import('./details/PublicOfferingPricing').then((module) => ({
    default: module.PublicOfferingPricing,
  })),
);
const PublicOfferingLocation = lazyComponent(() =>
  import('./details/PublicOfferingLocation').then((module) => ({
    default: module.PublicOfferingLocation,
  })),
);
const PublicOfferingSoftwareCatalog = lazyComponent(() =>
  import('./details/PublicOfferingSoftwareCatalog').then((module) => ({
    default: module.PublicOfferingSoftwareCatalog,
  })),
);
const PublicOfferingPartitions = lazyComponent(() =>
  import('./details/PublicOfferingPartitions').then((module) => ({
    default: module.PublicOfferingPartitions,
  })),
);
const PublicOfferingQoS = lazyComponent(() =>
  import('./details/PublicOfferingQoS').then((module) => ({
    default: module.PublicOfferingQoS,
  })),
);
const PublicOfferingDocuments = lazyComponent(() =>
  import('./details/PublicOfferingDocuments').then((module) => ({
    default: module.PublicOfferingDocuments,
  })),
);
const PublicOfferingTermsOfService = lazyComponent(() =>
  import('./details/PublicOfferingTermsOfService').then((module) => ({
    default: module.PublicOfferingTermsOfService,
  })),
);
const PublicOfferingDocumentationAndSupport = lazyComponent(() =>
  import('./details/PublicOfferingDocumentationAndSupport').then((module) => ({
    default: module.PublicOfferingDocumentationAndSupport,
  })),
);

export const getTabs = (
  offering?: Offering,
  category?: Category,
  hasActiveTos = false,
  concealPricing = false,
  resourceRequestCount = 0,
): PageBarTab[] => {
  if (!offering) {
    // Return an empty array or placeholders until the offering is loaded
    return [];
  }

  const { grouped, standalone } = splitSections(
    getFilledSections(category?.sections, offering.attributes),
  );

  const showDescriptionTab =
    offering?.full_description ||
    offering?.description ||
    grouped.length > 0 ||
    hasOfferingReferenceData(offering);

  const showGettingStartedTab = offering?.getting_started;

  return [
    showDescriptionTab && {
      title: translate('Description'),
      key: 'description',
      component: PublicOfferingInfo,
    },
    // Sections marked "Show as a separate tab" follow the description.
    ...standalone.map((section) => ({
      title: section.title,
      key: `${SECTION_TAB_PREFIX}${section.key}`,
      component: PublicOfferingSectionTab,
    })),
    showGettingStartedTab
      ? {
          title: translate('Getting started'),
          key: 'getting-started',
          component: PublicOfferingGettingStarted,
        }
      : null,
    isFeatureVisible(MarketplaceFeatures.catalogue_only) ||
    isFeatureVisible(
      MarketplaceFeatures.conceal_offering_pricing_tab_in_public_view,
    ) ||
    concealPricing ||
    // Nothing is invoiced for the offering itself -- an OpenStack volume or
    // instance is billed through its tenant, whose plans the API hands down
    // -- so a price list here would quote plans nobody is charged by.
    offering.billable === false ||
    !offering.plans?.length
      ? null
      : {
          title: translate('Pricing'),
          key: 'pricing',
          component: PublicOfferingPricing,
        },
    isFeatureVisible(MarketplaceFeatures.catalogue_only) ||
    isFeatureVisible(
      MarketplaceFeatures.conceal_offering_pricing_tab_in_public_view,
    ) ||
    concealPricing
      ? null
      : {
          title: translate('Components'),
          key: 'components',
          component: PublicOfferingComponents,
        },
    !offering?.files?.length
      ? null
      : {
          title: translate('Documents'),
          key: 'documents',
          component: PublicOfferingDocuments,
        },
    offering?.software_catalogs?.length
      ? {
          title: translate('Software'),
          key: 'software',
          component: PublicOfferingSoftwareCatalog,
        }
      : null,
    isFeatureVisible(MarketplaceFeatures.display_offering_partitions) &&
    offering?.partitions?.length
      ? {
          title: translate('Slurm partitions'),
          key: 'partitions',
          component: PublicOfferingPartitions,
        }
      : null,
    isFeatureVisible(MarketplaceFeatures.display_offering_partitions) &&
    offering?.qos_profiles?.length
      ? {
          title: translate('QoS profiles'),
          key: 'qos-profiles',
          component: PublicOfferingQoS,
        }
      : null,
    offering?.screenshots.length
      ? {
          title: translate('Images'),
          key: 'images',
          component: PublicOfferingImages,
        }
      : null,
    offering.latitude && offering.longitude
      ? {
          title: translate('Location'),
          key: 'location',
          component: PublicOfferingLocation,
        }
      : null,
    hasActiveTos
      ? {
          title: translate('Terms of Service'),
          key: 'terms-of-service',
          component: PublicOfferingTermsOfService,
        }
      : null,
    offering?.documentation_url || offering?.helpdesk_url
      ? {
          title: translate('Documentation & support'),
          key: 'documentation-support',
          component: PublicOfferingDocumentationAndSupport,
        }
      : null,
    // Same gate as the Request button, and only when there is something to
    // show — an always-present empty tab is noise on every other offering.
    isProposalRequestEnabled() && resourceRequestCount > 0
      ? {
          title: translate('My requests'),
          count: resourceRequestCount,
          key: 'my-requests',
          component: OfferingResourceRequests,
        }
      : null,
  ].filter(Boolean);
};

export const OfferingPublicUIView = () => {
  const {
    params: { uuid },
  } = useCurrentStateAndParams();

  const user = useUser();

  const { isLoading, error, data, refetch, isRefetching } = useQuery({
    queryKey: [PUBLIC_OFFERING_DATA_QUERY_KEY, uuid, user?.uuid],

    queryFn: async () => {
      // Use isAuthenticated() which checks localStorage token synchronously,
      // rather than user from Redux which may not be loaded yet on page refresh
      const options = isAuthenticated() ? undefined : { auth: null };
      const offering = (await marketplacePublicOfferingsRetrieve({
        path: { uuid },
        ...options,
      }).then((response) => response.data)) as Offering;
      const category = await marketplaceCategoriesRetrieve({
        path: { uuid: offering.category_uuid },
        ...options,
      }).then((response) => response.data);

      // Check if offering has active ToS (only for authenticated users)
      let hasActiveTos = false;
      let concealPricing = false;
      if (isAuthenticated()) {
        try {
          const tosData = await marketplaceOfferingTermsOfServiceList({
            query: { offering_uuid: offering.uuid, is_active: true },
          }).then((response) => response.data || []);
          hasActiveTos = tosData.length > 0;
        } catch {
          hasActiveTos = false;
        }

        // Conceal prices when none of the user's organizations shows project
        // costs to the user: nowhere to order this offering with prices shown.
        try {
          const customers = await customersList({
            query: {
              field: [
                'uuid',
                'project_billing_visibility',
                'display_billing_info_in_projects',
              ],
            },
          }).then((response) => response.data);
          if (customers.length > 0) {
            concealPricing = !customers.some((c) =>
              canSeeBillingInCustomerProjects(user, c),
            );
          }
        } catch {
          concealPricing = false;
        }
      }

      return { offering, category, hasActiveTos, concealPricing };
    },

    refetchOnWindowFocus: false,
    staleTime: UI_STALE_TIME,
  });

  // Counts only what this user requested for this offering, so the tab appears
  // exactly when it would have rows. Anonymous visitors never have any.
  // `involved` as the tab's own list sends it: staff and support read every
  // proposal, and without it they would count requests the tab never lists.
  const { data: resourceRequestCount } = useQuery({
    queryKey: ['OfferingResourceRequestCount', uuid, user?.uuid],
    queryFn: () =>
      // The count action answers in the X-Result-Count header, not the body.
      proposalMyRequestedResourcesCount({
        query: { offering_uuid: uuid, involved: true },
      }).then((result) => fetchResultCount(result) || 0),
    enabled: Boolean(user && isProposalRequestEnabled()),
    refetchOnWindowFocus: false,
    staleTime: UI_STALE_TIME,
  });

  const tabs = useMemo(
    () =>
      getTabs(
        data?.offering,
        data?.category,
        data?.hasActiveTos,
        data?.concealPricing,
        resourceRequestCount,
      ),
    [data, resourceRequestCount],
  );
  const { tabSpec } = usePageTabsTransmitter(tabs);

  const router = useRouter();
  const breadcrumbItems = useMemo(
    () => getPublicOfferingBreadcrumbItems(data?.offering, router),
    [data?.offering, router],
  );
  useBreadcrumbs(breadcrumbItems);

  return (
    <>
      <LayoutSlot name="hero">
        <OfferingViewHero
          offering={data?.offering}
          refetch={refetch}
          isLoading={isLoading}
          isRefetching={isRefetching}
          error={error}
          isPublic
        />
      </LayoutSlot>
      <UIView
        render={(Component, { key, ...props }) => {
          // Use tabSpec.component if available (for tab navigation)
          const ComponentToRender = tabSpec?.component || Component;
          return (
            <ComponentToRender
              key={key}
              {...props}
              refetch={refetch}
              data={data}
              isLoading={isLoading}
              error={error}
              tabSpec={tabSpec}
              offering={data?.offering}
              category={data?.category}
            />
          );
        }}
      />
    </>
  );
};
