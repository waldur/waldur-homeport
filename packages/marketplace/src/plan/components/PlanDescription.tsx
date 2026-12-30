import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { CloseDialogButton, ModalDialog, sanitizeHtml } from 'waldur-ui';

interface PlanDescriptionProps {
  description: string;
}

export const PlanDescription = ({ description }: PlanDescriptionProps) => {
  const html = useMemo(() => sanitizeHtml(description), [description]);
  return (
    <ModalDialog
      title={translate('Plan description')}
      footer={<CloseDialogButton label={translate('Ok')} />}
    >
      <span className="rich-text" dangerouslySetInnerHTML={{ __html: html }} />
    </ModalDialog>
  );
};
