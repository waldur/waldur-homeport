import { FunctionComponent, ReactNode } from 'react';

// One titled section of the template form's bordered box, drawn like its
// Summary section: a header strip, then the fields.
export const GroupSection: FunctionComponent<{
  title: ReactNode;
  children: ReactNode;
}> = ({ title, children }) => (
  <div className="border-t border-t-secondary first:border-t-0">
    <div className="border-b border-secondary px-[var(--card-spacer)] py-[var(--card-header-py)]">
      <div className="mb-[var(--card-title-spacer-y)]">{title}</div>
    </div>
    <div className="p-[var(--card-spacer)]">{children}</div>
  </div>
);
