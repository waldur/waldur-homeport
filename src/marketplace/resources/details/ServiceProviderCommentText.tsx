import { truncate } from 'es-toolkit/compat';
import { FC } from 'react';

import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';

import { ServiceProviderCommentModal } from './ServiceProviderCommentModal';

import '@/user/OfferingUsersWarningBar.scss';

const MAX_COMMENT_LENGTH = 100;

interface ServiceProviderCommentTextProps {
  comment: string;
  commentUrl?: string;
}

/**
 * A service provider's comment as warning bars show it: cut to one line, with
 * "Show more" opening the full text. A comment with a link always offers
 * "Show more", since the link is only shown in the dialog.
 */
export const ServiceProviderCommentText: FC<
  ServiceProviderCommentTextProps
> = ({ comment, commentUrl }) => {
  const { openDialog } = useModal();
  const text = comment.trim();
  const isLongComment = text.length > MAX_COMMENT_LENGTH;
  const showMore = isLongComment || Boolean(commentUrl);

  return (
    <>
      {isLongComment ? truncate(text, { length: MAX_COMMENT_LENGTH }) : text}
      {showMore && (
        <>
          {' '}
          <button
            type="button"
            onClick={() =>
              openDialog(ServiceProviderCommentModal, {
                comment: text,
                commentUrl,
                size: 'sm',
              })
            }
            className="resource-warning-bar__show-more"
          >
            {translate('Show more')}
          </button>
        </>
      )}
    </>
  );
};
