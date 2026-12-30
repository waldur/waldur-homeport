import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';

import { BaseButton } from '../Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../Card';
import { cn } from '../cn';

import type { PropertyCardProps } from './types';

export const PropertyCard: FC<PropertyCardProps> = ({
  refreshLabel = translate('Refresh'),
  loadingLabel = translate('Loading'),
  ...props
}) => {
  // Header controls belong on the card even when the page tab already names it.
  const showHeader =
    Boolean(props.title) ||
    Boolean(props.description) ||
    Boolean(props.actions) ||
    Boolean(props.refetch);

  return (
    <Card
      data-slot="property-card"
      bordered={props.bordered}
      className={props.className}
    >
      {showHeader && (
        // The actions keep the page's text, not the header's bold 14px.
        <CardHeader
          className={cn(
            'font-normal text-primary text-[length:inherit]',
            props.headerClassName,
          )}
        >
          <div
            className={cn(
              'my-[0.5rem] mr-[0.5rem] ml-0 flex items-center gap-2',
              // Beside the actions, the description wraps under the title.
              Boolean(props.description) && 'min-w-60 flex-1 flex-wrap gap-y-0',
            )}
          >
            {Boolean(props.title) && (
              <CardTitle size="lg" className="my-0 mr-0">
                {props.title}
              </CardTitle>
            )}
            {props.refetch &&
              (props.loading ? (
                <BaseButton
                  iconNode={
                    <span className="animation-spin">
                      <ArrowsClockwiseIcon weight="bold" />
                    </span>
                  }
                  tooltip={loadingLabel}
                  onClick={() => {}}
                  variant="text-secondary"
                  disabled
                  size="lg"
                />
              ) : (
                <BaseButton
                  variant="text-secondary"
                  onClick={props.refetch}
                  tooltip={refreshLabel}
                  iconNode={<ArrowsClockwiseIcon size={20} weight="bold" />}
                />
              ))}
            {Boolean(props.description) && (
              <CardDescription className="mt-1 basis-full">
                {props.description}
              </CardDescription>
            )}
          </div>
          {Boolean(props.actions) && (
            <div
              className={cn(
                'my-[0.5rem] flex grow flex-wrap items-center justify-end gap-2.5',
                Boolean(props.description) && 'grow-0',
              )}
            >
              {props.actions}
            </div>
          )}
        </CardHeader>
      )}
      <CardContent className="pt-0 pb-4">{props.children}</CardContent>
    </Card>
  );
};
