import { useQueries } from '@tanstack/react-query';
import { useMemo, useRef } from 'react';
import { K8sCommonFlavor, openstackFlavorsList } from 'waldur-js-client';

import { MAX_PAGE_SIZE } from '@/core/api';
import { UI_STALE_TIME } from '@/core/constants';

import { intersectSiteFlavors } from './k8s-types';

/**
 * The flavors every one of the sites the customer picked has under one name
 * with the same size, each with that site's own flavor. Empty until every
 * site is picked and its flavors loaded.
 */
export const useSiteCommonFlavors = (
  siteOfferingUuids: Array<string | undefined>,
  enabled: boolean,
): { flavors: K8sCommonFlavor[]; loading: boolean; failed: boolean } => {
  const complete =
    enabled && siteOfferingUuids.length > 0 && siteOfferingUuids.every(Boolean);
  const results = useQueries({
    queries: (complete ? siteOfferingUuids : []).map((offeringUuid) => ({
      queryKey: ['k8s-site-flavors', offeringUuid],
      queryFn: () =>
        openstackFlavorsList({
          query: { offering_uuid: offeringUuid, page_size: MAX_PAGE_SIZE },
        }).then((response) => response.data),
      staleTime: UI_STALE_TIME,
    })),
  });
  // useQueries gives a new array every render: recompute only when data lands.
  const updatedAtKey = results.map((r) => r.dataUpdatedAt ?? 0).join('|');
  const sitesKey = siteOfferingUuids.join('|');
  const resultsRef = useRef(results);
  resultsRef.current = results;
  const flavors = useMemo(() => {
    const current = resultsRef.current;
    if (!complete || current.some((result) => !result.data)) {
      return [];
    }
    return intersectSiteFlavors(
      siteOfferingUuids as string[],
      current.map((result) => result.data),
    );
  }, [updatedAtKey, sitesKey, complete]);
  return {
    flavors,
    loading: complete && results.some((result) => result.isLoading),
    failed: complete && results.some((result) => result.isError),
  };
};
