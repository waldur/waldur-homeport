import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Badge } from 'waldur-ui';

/** That the call words the mail itself; ``forStep`` when the rule's step
 * words it for itself, in place of the call's wording. */
export const CustomisedMark: FC<{ forStep?: boolean }> = ({ forStep }) => (
  <Badge
    variant="neutral"
    size="sm"
    shape="pill"
    tone="outline"
    data-testid="mail-customised"
  >
    {forStep ? translate('Customized for this step') : translate('Customized')}
  </Badge>
);
