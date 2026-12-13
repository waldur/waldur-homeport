import { createAppRouter } from 'waldur-shell';

interface Route {
  /** The chosen call, from `?call=`. */
  callUuid?: string;
}

const router = createAppRouter<Route>({
  appName: 'call-forms',
  // The API writes uuids without dashes; a pasted one may have them.
  parse: (_path, params) => ({
    callUuid: params.get('call')?.replace(/-/g, '').toLowerCase() || undefined,
  }),
});

export const { useRoute, navigate, replace, renderLink } = router;

/** The application form page of a call. */
export const formHref = (callUuid?: string) =>
  router.href('', { call: callUuid });
