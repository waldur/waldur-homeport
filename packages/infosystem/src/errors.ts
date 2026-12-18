// The two parts of the portal's error handling the infosystem helpers need,
// without the portal's router and notifications they sit beside there.

const ENVELOPE_KEYS = ['response', 'status', 'statusText', 'url', 'body'];

/** An SDK error's body: its fields, without the response envelope. */
export const getErrorBody = (error): Record<string, any> | undefined => {
  if (!error || typeof error !== 'object') return undefined;
  if (error.data && typeof error.data === 'object') return error.data;
  const body = Object.fromEntries(
    Object.entries(error).filter(([key]) => !ENVELOPE_KEYS.includes(key)),
  );
  return Object.keys(body).length ? body : undefined;
};

/** An SDK error's HTTP status. */
export const getErrorStatus = (error): number | undefined =>
  error?.response?.status ?? error?.status;
