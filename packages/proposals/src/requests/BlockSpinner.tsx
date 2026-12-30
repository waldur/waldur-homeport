import { LoadingSpinner } from 'waldur-ui';

/** In place of a part of the page that is loading. */
export const BlockSpinner = () => (
  <div className="mb-4 flex justify-center">
    <LoadingSpinner className="size-7 text-brand" />
  </div>
);
