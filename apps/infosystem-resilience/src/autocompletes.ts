import { createLoadOptions } from 'waldur-api-client';
import { marketplacePublicOfferingsList, projectsList } from 'waldur-js-client';

/** The organization's projects to pick from, searched by name. */
export const projectAutocomplete = (customer?: string) =>
  createLoadOptions(projectsList, 'name', {
    field: ['name', 'uuid', 'url', 'is_industry', 'customer_uuid'],
    o: ['name'],
    ...(customer ? { customer: [customer] } : {}),
  });

/** Active public offerings to pick from, searched by name. */
export const publicOfferingsAutocomplete = (extraQuery?: object) =>
  createLoadOptions(marketplacePublicOfferingsList, 'name', {
    field: [
      'name',
      'uuid',
      'url',
      'category_title',
      'thumbnail',
      'customer_name',
      'customer_uuid',
    ],
    o: ['name'],
    state: ['Active'],
    ...extraQuery,
  } as any);
