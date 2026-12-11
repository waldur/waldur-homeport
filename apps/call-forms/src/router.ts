import { createAppRouter } from 'waldur-shell';

interface Route {
  /** The chosen call, from `?call=`. */
  callUuid?: string;
}

const router = createAppRouter<Route>({
  appName: 'call-forms',
  parse: (_path, params) => ({ callUuid: params.get('call') || undefined }),
});

export const { useRoute, navigate, replace, renderLink } = router;

/** The application form page of a call. */
export const formHref = (callUuid?: string) =>
  router.href('', { call: callUuid });
