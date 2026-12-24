import { FC } from 'react';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';

/** The issue's open questions, each with the answer the mocks assume. */
export const MembershipReviewQuestionsMock: FC = () => (
  <PropertyList variant="summary">
    <PropertyItem
      label={translate(
        'Can a project turn it off when the organization has it on?',
      )}
      value={translate(
        'No. The organization’s decision holds; a project can only add reviews where the organization has none.',
      )}
    />
    <PropertyItem
      label={translate('Who may switch it on?')}
      value={translate(
        'Organization owners and staff for the organization; also the PI for their own project.',
      )}
    />
    <PropertyItem
      label={translate('Is the interval always a quarter?')}
      value={translate('Yes, for now. One less setting; revisit if asked.')}
    />
    <PropertyItem
      label={translate('Is one review by the PI or any deputy enough?')}
      value={translate(
        'Yes. The first to complete it closes it for all; the others see that it was done.',
      )}
    />
    <PropertyItem
      label={translate('Must every member be confirmed one by one?')}
      value={translate(
        'Every member needs a decision, but "Keep all undecided" sets the rest at once, as a deliberate click.',
      )}
    />
    <PropertyItem
      label={translate(
        'Does the owner still review people the project already reviewed?',
      )}
      value={translate(
        'No. The organization review leaves out project-only members of projects reviewed in the same quarter.',
      )}
    />
    <PropertyItem
      label={translate('Does the pop-up stay?')}
      value={translate(
        'No. The bar on the project and the Pending tasks entry replace it.',
      )}
    />
  </PropertyList>
);
