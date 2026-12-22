import { LockIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { getCallReadOnlyReason } from 'waldur-proposals';
import { NoResult } from 'waldur-ui';

import { PreviewFormButton } from './WholePreview';

/** A form of an archived call: read-only for everyone, staff too. */
export const ArchivedForm = ({
  callUuid,
  formUuid,
  application,
}: {
  callUuid: string;
  formUuid: string;
  /** The call's application form, previewed with its built-in parts. */
  application?: boolean;
}) => (
  <NoResult
    icon={<LockIcon weight="bold" size={24} />}
    title={translate('This form can no longer be changed')}
    message={getCallReadOnlyReason({ state: 'archived' })}
    actions={
      <PreviewFormButton
        callUuid={callUuid}
        formUuid={formUuid}
        application={application}
      />
    }
  />
);
