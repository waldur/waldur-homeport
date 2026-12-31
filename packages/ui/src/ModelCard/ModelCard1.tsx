import classNames from 'classnames';
import { FC, MouseEvent, ReactNode } from 'react';

import { Avatar } from '../Avatar';
import { Card, CardContent, CardFooter } from '../Card';
import { getAbbreviation } from '../getAbbreviation';
import { ImagePlaceholder } from '../ImagePlaceholder';

import { CLICKABLE_CARD_CLASSNAME } from './clickableCard';

const LINE_CLAMP = { 1: 'line-clamp-1', 2: 'line-clamp-2', 3: 'line-clamp-3' };

// A click on a control inside the card (a "+N" button, a link) is that
// control's own; only a click elsewhere on the card opens it.
const INNER_CONTROL =
  'a, button, input, select, textarea, [role="button"], [role="link"]';

const isFromInnerControl = (event: MouseEvent<HTMLElement>) => {
  const control = (event.target as Element).closest(INNER_CONTROL);
  return (
    control !== null &&
    control !== event.currentTarget &&
    event.currentTarget.contains(control)
  );
};

interface ModelCard1Props {
  title: string;
  titleNode?: ReactNode;
  subtitle?: string;
  ellipsisLines?: 1 | 2 | 3;
  logo?: string;
  body?: ReactNode;
  image?: string;
  imageCover?: boolean;
  placeholder?: ReactNode;
  footer?: ReactNode;
  clickable?: boolean;
  onClick?: () => void;
}

export const ModelCard1: FC<ModelCard1Props> = ({
  ellipsisLines = 1,
  ...props
}) => (
  <Card
    bordered
    className={classNames(
      'h-full overflow-hidden',
      props.clickable && CLICKABLE_CARD_CLASSNAME,
    )}
    data-testid="model-card"
    onClick={
      props.onClick
        ? (event: MouseEvent<HTMLDivElement>) => {
            if (!isFromInnerControl(event)) props.onClick();
          }
        : undefined
    }
  >
    {(props.image || props.placeholder) && (
      <div className="h-[85px] flex items-center justify-center border-b border-b-secondary">
        {props.image ? (
          <img
            alt="model-card"
            src={props.image}
            height={85}
            className={
              props.imageCover ? 'w-full h-full object-cover' : 'm-auto p-2.5'
            }
          />
        ) : (
          props.placeholder
        )}
      </div>
    )}
    <CardContent className="p-4 flex flex-col">
      <div
        className={classNames('flex items-center gap-3', props.body && 'mb-5')}
      >
        {props.logo ? (
          <Avatar
            src={props.logo}
            size={48}
            shape="circle"
            isContain
            fallbackClassName="bg-transparent"
          />
        ) : (
          <ImagePlaceholder width="48px" height="48px" circle>
            {getAbbreviation(props.title, 3)}
          </ImagePlaceholder>
        )}
        <div
          className={classNames(
            LINE_CLAMP[ellipsisLines],
            // min-w-0 lets the title shrink past its longest word; line-clamp
            // already clips it, and the title inherits the word breaking.
            'grow min-w-0 wrap-break-word',
          )}
        >
          <div
            className={classNames(
              'text-base font-medium',
              LINE_CLAMP[ellipsisLines],
              // Card title margin.
              props.subtitle ? 'mb-[var(--card-title-spacer-y)]' : 'mb-0',
            )}
          >
            {props.titleNode || props.title}
          </div>
          {props.subtitle && (
            <div className="-mt-[calc(var(--card-title-spacer-y)*0.5)] text-tertiary font-medium ellipsis">
              {props.subtitle}
            </div>
          )}
        </div>
      </div>
      {props.body &&
        (typeof props.body === 'object' ? (
          props.body
        ) : (
          // It must not grow with the card: a taller box shows the lines
          // that line-clamp cut.
          <p className="last:mb-0 text-quaternary text-sm shrink-0 line-clamp-3">
            {props.body}
          </p>
        ))}
    </CardContent>
    {props.footer && (
      <CardFooter className="py-3 px-4">{props.footer}</CardFooter>
    )}
  </Card>
);
