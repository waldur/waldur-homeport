import { ComponentProps, FC } from 'react';

import { ComplianceSummary as SharedComplianceSummary } from 'waldur-proposals';

// Rich text answers need the portal's own markdown rules, which hold against
// its legacy reboot.
import '@/core/SafeMarkdown.scss';
import { usesCallVocabulary } from '@/proposals/presentation';

export { useShowsComplianceSection } from 'waldur-proposals';

/** The shared card of the application form's answers, in the portal's words. */
export const ComplianceSummary: FC<
  Omit<ComponentProps<typeof SharedComplianceSummary>, 'callVocabulary'>
> = (props) => (
  <SharedComplianceSummary {...props} callVocabulary={usesCallVocabulary()} />
);
