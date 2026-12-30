import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { CloseDialogButton, ModalDialog, sanitizeHtml } from 'waldur-ui';

interface PlanDescriptionProps {
  resolve: {
    plan_description: string;
  };
}

export const PlanDescription = (props: PlanDescriptionProps) => {
  const html = useMemo(
    () => sanitizeHtml(props.resolve.plan_description),
    [props.resolve.plan_description],
  );
  return (
    <ModalDialog
      title={translate('Plan description')}
      footer={<CloseDialogButton label={translate('Ok')} />}
    >
      <span className="rich-text" dangerouslySetInnerHTML={{ __html: html }} />
    </ModalDialog>
  );
};
