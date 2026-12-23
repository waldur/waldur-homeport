import type { OfferingPromiseSourceEnum } from 'waldur-js-client';
import { client } from 'waldur-js-client/client.gen';

/** Where an offering's promise comes from. */
export type PromiseSource = OfferingPromiseSourceEnum;

/**
 * An offering's availability promise, one per offering. Not in the SDK yet,
 * so the endpoint is called through the client by URL.
 */
export interface OfferingPromise {
  url: string;
  uuid: string;
  offering: string;
  offering_name: string;
  /** In percent, as a decimal string: "99.950". */
  availability: string;
  source: PromiseSource;
  note: string;
  modified: string;
  modified_by_name: string | null;
}

export interface OfferingPromiseBody {
  availability: string;
  source: PromiseSource;
  note: string;
}

const LIST_URL = '/api/infosystem-offering-promises/';
const DETAIL_URL = '/api/infosystem-offering-promises/{uuid}/';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** The offering's promise, or null when it has none. */
export const getOfferingPromise = (offeringUuid: string) =>
  client
    .get({
      url: LIST_URL,
      query: { offering_uuid: offeringUuid },
      throwOnError: true,
    })
    .then(
      (response) => ((response.data as OfferingPromise[]) || [])[0] || null,
    );

export const createOfferingPromise = (
  offeringUuid: string,
  body: OfferingPromiseBody,
) =>
  client
    .post({
      url: LIST_URL,
      body: { offering: offeringUuid, ...body },
      headers: JSON_HEADERS,
      throwOnError: true,
    })
    .then((response) => response.data as OfferingPromise);

export const updateOfferingPromise = (
  uuid: string,
  body: OfferingPromiseBody,
) =>
  client
    .patch({
      url: DETAIL_URL,
      path: { uuid },
      body,
      headers: JSON_HEADERS,
      throwOnError: true,
    })
    .then((response) => response.data as OfferingPromise);

export const deleteOfferingPromise = (uuid: string) =>
  client.delete({ url: DETAIL_URL, path: { uuid }, throwOnError: true });
