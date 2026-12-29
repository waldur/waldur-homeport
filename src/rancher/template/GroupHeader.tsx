import { FunctionComponent, ReactNode } from 'react';

import { StepCard } from 'waldur-ui';

// One section of the template form, as a deploy form's step card.
export const GroupSection: FunctionComponent<{
  title: ReactNode;
  children: ReactNode;
}> = ({ title, children }) => <StepCard title={title}>{children}</StepCard>;
