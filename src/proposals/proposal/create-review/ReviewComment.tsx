import classNames from 'classnames';
import { FC, PropsWithChildren } from 'react';

import { Avatar, FormHeading, PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import { ReviewScale } from '@/proposals/review/reviewScale';
import { ReviewScore } from '@/proposals/review/ReviewScore';

interface ReviewCommentProps {
  title?: string;
  image?: string | null;
  score?: number;
  /** The scale the score is on; 1 to 5 when not given. */
  scale?: ReviewScale;
  time?: string;
  className?: string;
  /** Below a table, about all of it: plain key/value rows. */
  nested?: boolean;
}

/** As an expanded row's details read: one key/value row each. */
const NestedReviewComment: FC<PropsWithChildren<ReviewCommentProps>> = (
  props,
) => (
  <PropertyList variant="summary" className={props.className}>
    <PropertyItem label={translate('Reviewer')} value={props.title} />
    <PropertyItem label={translate('Date')} value={props.time} />
    <PropertyItem
      label={translate('Comment')}
      value={
        <>
          {props.children ? (
            <span className="whitespace-pre-line">{props.children}</span>
          ) : (
            <span className="italic">{translate('No explanation')}</span>
          )}
          <ReviewScore value={props.score} scale={props.scale} size={16} />
        </>
      }
    />
  </PropertyList>
);

export const ReviewComment: FC<PropsWithChildren<ReviewCommentProps>> = (
  props,
) => {
  if (props.nested) return <NestedReviewComment {...props} />;
  return (
    <div
      className={classNames(
        'review-comment flex p-4 gap-3',
        'bg-brand-subtle',
        props.className,
      )}
    >
      <Avatar
        fallbackClassName="bg-tertiary text-quaternary"
        name={props.title}
        src={props.image}
        size={32}
      />

      <div>
        <FormHeading className="mb-0">
          {props.title}
          {Boolean(props.time) && (
            <small className="text-quaternary ms-1.5 font-normal">
              {props.time}
            </small>
          )}
        </FormHeading>
        {props.children ? (
          <p className="text-quaternary mb-0 whitespace-pre-line">
            {props.children}
          </p>
        ) : (
          <p className="text-quaternary italic mb-0">
            {translate('No explanation')}
          </p>
        )}
        <ReviewScore value={props.score} scale={props.scale} size={16} />
      </div>
    </div>
  );
};
