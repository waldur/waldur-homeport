import { DEHYDRATION_DEFERRED } from './dehydrationGuard';

const DEHYDRATED_DEVICE =
  /\/_matrix\/client\/unstable\/org\.matrix\.msc3814\.v1\/dehydrated_device$/;
const DEHYDRATED_DEVICE_EVENTS =
  /\/_matrix\/client\/unstable\/org\.matrix\.msc3814\.v1\/dehydrated_device\/[^/]+\/events$/;

/**
 * The fetch of one Matrix client.
 *
 * matrix-js-sdk reads the events queued for the dehydrated device with GET and
 * a `from` parameter, while Tuwunel serves them only as the earlier POST with
 * `next_batch` in the body. Without them, room keys sent while the user had no
 * client open are lost, and messages from that time cannot be decrypted. This
 * sends that one request as a POST, which Tuwunel keeps serving once it adds
 * the GET.
 *
 * A new dehydrated device is uploaded only when `guard` lets it go, and is
 * otherwise answered here with an error the SDK gives up on.
 */
export const createHomeserverFetch =
  (guard?: { deferUpload(): boolean }): typeof fetch =>
  (input, init) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (input instanceof Request) return fetch(input, init);
    const url = absoluteUrl(input);
    if (
      method === 'PUT' &&
      url &&
      DEHYDRATED_DEVICE.test(url.pathname) &&
      guard?.deferUpload()
    ) {
      return Promise.resolve(deferred());
    }
    if (
      method !== 'GET' ||
      !url ||
      !DEHYDRATED_DEVICE_EVENTS.test(url.pathname)
    ) {
      return fetch(input, init);
    }
    const from = url.searchParams.get('from');
    url.searchParams.delete('from');
    const headers = new Headers(init?.headers);
    headers.set('Content-Type', 'application/json');
    return fetch(url, {
      ...init,
      method: 'POST',
      headers,
      body: JSON.stringify(from ? { next_batch: from } : {}),
    }).then((response) => endOnLastPage(response, from));
  };

// JSON, so matrix-js-sdk raises it as a MatrixError carrying this errcode.
const deferred = () =>
  new Response(
    JSON.stringify({
      errcode: DEHYDRATION_DEFERRED,
      error: 'Waiting for the key backup',
    }),
    { status: 409, headers: { 'Content-Type': 'application/json' } },
  );

const absoluteUrl = (input: string | URL): URL | null => {
  try {
    return new URL(input);
  } catch {
    return null;
  }
};

// The SDK reads pages until one has no `next_batch`. Tuwunel ends with an
// empty page whose `next_batch` is null, which the SDK would take for another
// page and start over from the first, for ever. An empty batch, or one that
// does not move past the page just read, would too.
const endOnLastPage = async (
  response: Response,
  from: string | null,
): Promise<Response> => {
  if (!response.ok) return response;
  let page;
  try {
    page = await response.clone().json();
  } catch {
    return response;
  }
  if (
    page?.events?.length &&
    typeof page.next_batch === 'string' &&
    page.next_batch &&
    page.next_batch !== from
  ) {
    return response;
  }
  const { next_batch: _, ...last } = page ?? {};
  return new Response(JSON.stringify(last), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
};
