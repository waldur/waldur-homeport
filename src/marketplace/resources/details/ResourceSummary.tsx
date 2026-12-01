import { Fragment, FunctionComponent, PropsWithChildren, useMemo } from 'react';
import { Resource } from 'waldur-js-client';

import { PropertyItem } from 'waldur-ui';

import { getResourceSummaryFields } from './utils';

interface ResourceSummaryProps {
  resource: Resource;
  scope: { error_message?; error_traceback? };
  offering?: Parameters<typeof getResourceSummaryFields>[0]['offering'];
}

export const ResourceSummary: FunctionComponent<
  PropsWithChildren<ResourceSummaryProps>
> = ({ resource, scope, offering, children }) => {
  const fields = useMemo(
    () =>
      getResourceSummaryFields({
        resource,
        scope,
        offering,
        exclude: ['name', 'status'],
      }),
    [resource, offering],
  );

  return (
    <>
      {fields.map((field, i) =>
        field.custom ? (
          <Fragment key={i}>{field.custom}</Fragment>
        ) : field.value ? (
          <PropertyItem
            key={i}
            label={field.label}
            value={field.value}
            hasCopy={field.hasCopy}
            tooltip={field.tooltip}
            valueClass={field.valueClass}
          />
        ) : null,
      )}
      {children}
    </>
  );
};
