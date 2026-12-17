import { FC } from 'react';
import { ProviderOfferingDetails } from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { translate } from '@/i18n';

/**
 * What the provider has to do for releases that the offering's integration
 * will not, such as a site agent that does not install them. The backend
 * phrases it, and sends none when there is nothing to say.
 */
export const ReleaseAdvisory: FC<{
  offering: Pick<ProviderOfferingDetails, 'release_advisory'>;
  className?: string;
}> = ({ offering, className }) =>
  offering.release_advisory ? (
    <AlertItem
      type="floating"
      variant="warning"
      className={className}
      title={translate('The site agent does not install releases')}
      body={offering.release_advisory}
    />
  ) : null;
