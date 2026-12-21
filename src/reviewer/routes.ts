import { lazyComponent } from '@/core/lazyComponent';
import { StateDeclaration } from '@/core/types';

export const states: StateDeclaration[] = [
  // The deployment's ORCID_REDIRECT_URI. One address for every app that
  // offers Connect ORCID, so it lives here and returns the user to the app
  // that sent them. No parent: the page draws its own frame.
  {
    name: 'orcid-callback',
    url: '/orcid-callback/?code&state&error',
    component: lazyComponent(() =>
      import('./OrcidCallbackPage').then((module) => ({
        default: module.OrcidCallbackPage,
      })),
    ),
    data: {
      auth: true,
      // ORCID's answer has to survive a login if the session ran out.
      keepThroughLogin: true,
    },
  },
];
