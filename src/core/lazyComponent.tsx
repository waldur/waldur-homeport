import { createLazyComponent } from 'waldur-shell';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { ErrorMessage } from '@/ErrorMessage';
import { trackChunk } from '@/navigation/pageLoading';

/**
 * A route's page or a dialog, code-split. The mechanics are waldur-shell's,
 * shared with the micro-apps; the spinner, the error page and the route
 * loading bar are the portal's.
 */
export const lazyComponent = createLazyComponent({
  Spinner: LoadingSpinner,
  ErrorFallback: (props) => <ErrorMessage {...props} />,
  // Read when a chunk loads, not here: this module is part of import cycles.
  track: (download) => trackChunk(download),
});
