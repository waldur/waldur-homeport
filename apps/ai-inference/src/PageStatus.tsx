import { SparkleIcon } from '@phosphor-icons/react';
import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { QueryState, QueryStateQuery } from 'waldur-layout';
import { BaseButton, Card, CardContent, NoResult } from 'waldur-ui';

import { navigate } from './router';

/**
 * A page's content once the project's services have loaded; while they
 * load, when they fail to, or when the project has none, what it shows
 * instead.
 */
export const ServicesState = ({
  data,
  addHref,
  children,
}: {
  data: QueryStateQuery & { services: unknown[] };
  /** Where "Add a service" goes, when the page offers it. */
  addHref?: string;
  children: () => ReactNode;
}) => (
  <QueryState
    query={data}
    errorTitle={translate('Could not load the inference services')}
    isEmpty={!data.services.length}
    empty={
      <Card>
        <CardContent>
          <NoResult
            icon={<SparkleIcon weight="bold" size={24} />}
            title={translate('No inference service in this project yet')}
            message={translate(
              'Add one: once it is set up, a project manager can give you a key.',
            )}
            noAction={!addHref}
            actions={
              addHref ? (
                <BaseButton
                  variant="primary"
                  label={translate('Add a service')}
                  onClick={() => navigate(addHref)}
                />
              ) : undefined
            }
          />
        </CardContent>
      </Card>
    }
  >
    {children}
  </QueryState>
);
