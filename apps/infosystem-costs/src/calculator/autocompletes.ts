import { createLoadOptions } from 'waldur-api-client';
import { customersList, infosystemsList, projectsList } from 'waldur-js-client';

/** Organizations to pick from, searched by name. */
export const organizationAutocomplete = () =>
  createLoadOptions(customersList, 'query');

/** The organization's projects to pick from, searched by name. */
export const projectAutocomplete = (customer?: string) =>
  createLoadOptions(projectsList, 'name', {
    field: ['name', 'uuid', 'url', 'is_industry', 'customer_uuid'],
    o: ['name'],
    ...(customer ? { customer: [customer] } : {}),
  });

/** Infosystems to pick from, searched by name. */
export const infosystemAutocomplete = () =>
  createLoadOptions(infosystemsList, 'name');
