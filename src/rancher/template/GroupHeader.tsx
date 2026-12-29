import { FunctionComponent } from 'react';

export const GroupHeader: FunctionComponent<{ title }> = ({ title }) => (
  <div className="mt-5 first:mt-0 mb-4 text-base font-semibold text-primary">
    {title}
  </div>
);
