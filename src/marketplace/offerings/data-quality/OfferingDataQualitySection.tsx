import { FC } from 'react';

import { Card, CardContent, CardHeader, CardTitle } from 'waldur-ui';

import { translate } from '@/i18n';

import { OfferingSectionProps } from '../update/types';

import { OfferingLintFindings } from './OfferingLintFindings';

export const OfferingDataQualitySection: FC<OfferingSectionProps> = ({
  offering,
}) => (
  <Card>
    <CardHeader>
      <CardTitle as="div" className="mb-0">
        {translate('Data quality')}
      </CardTitle>
    </CardHeader>
    <CardContent>
      <p className="text-sm text-tertiary">
        {translate(
          'Checks of the prices, units, billing types and site of this offering that make it bill other than intended.',
        )}
      </p>
      <OfferingLintFindings offeringUuid={offering.uuid} />
    </CardContent>
  </Card>
);
