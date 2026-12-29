import { Offering } from 'waldur-js-client';

// The same offering gives the same object, so that the order form does not
// rebuild its steps on every render.
const orderFormOfferings = new WeakMap<object, unknown>();

/**
 * `offering` as the order form shows it: a release option, the input of the
 * `release` type, asks for nothing while the offering publishes no releases,
 * so it is left out of the inputs, as the backend ignores it.
 */
export const getOfferingForOrderForm = <
  T extends Pick<Offering, 'options' | 'plugin_options'>,
>(
  offering: T,
): T => {
  const options = offering?.options;
  const releaseKeys = Object.entries(options?.options || {})
    .filter(([, option]) => option?.type === 'release')
    .map(([key]) => key);
  if (!releaseKeys.length || offering.plugin_options?.releases_enabled) {
    return offering;
  }
  const cached = orderFormOfferings.get(offering);
  if (cached) {
    return cached as T;
  }
  const result = {
    ...offering,
    options: {
      ...options,
      order: (options.order || []).filter((key) => !releaseKeys.includes(key)),
      options: Object.fromEntries(
        Object.entries(options.options).filter(
          ([key]) => !releaseKeys.includes(key),
        ),
      ),
    },
  };
  orderFormOfferings.set(offering, result);
  return result;
};
