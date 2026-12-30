import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { TextGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { notificationMessagesTemplatesList } from 'waldur-js-client';
import { LoadingErred, LoadingSpinner, sanitizeHtml } from 'waldur-ui';

import { validateMaxLength } from '../../validators';

/** The mail the invited get, with a message of the inviter's own. */
export const InviteMessage = () => {
  const {
    isLoading: loading,
    error,
    data: value,
    refetch: loadTemplate,
  } = useQuery({
    queryKey: ['InviteMessage', 'invitation_created'],
    queryFn: () =>
      notificationMessagesTemplatesList({
        query: { name: 'invitation_created' },
      }),
  });

  const htmlMessage = useMemo(() => {
    if (!value || !value.data.length) return '';
    return sanitizeHtml(
      value.data.find(
        (template) => template.path === 'users/invitation_created_message.html',
      )?.content || '',
    );
  }, [value]);

  return (
    <div className="custom-message pe-1.5">
      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <LoadingErred loadData={loadTemplate} />
      ) : (
        <span
          className="rich-text"
          dangerouslySetInnerHTML={{ __html: htmlMessage }}
        />
      )}
      <TextGroup
        name="extra_invitation_text"
        placeholder={translate('Enter custom message...')}
        validate={validateMaxLength(2000)}
        label={translate('Custom message')}
        description={translate(
          'You can add a message to be attached to the invitation email the users receive.',
        )}
      />
    </div>
  );
};
