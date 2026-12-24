import { FC, ReactNode } from 'react';
import { Form } from 'react-final-form';

import { DateTimeGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';

interface FormValues {
  due_at: string;
}

interface ExtendDeadlineFormProps {
  /** Who gets more time, and who does not. */
  subtitle: string;
  /** Whose deadline it is and what it is now. */
  children: ReactNode;
  validate(value: string | Date | null): string | undefined;
  isPending: boolean;
  /** Called with the new deadline, as the API takes it. */
  onExtend(dueAt: string): void;
}

/** The dialog giving one person or team more time on a proposal's step. */
export const ExtendDeadlineForm: FC<ExtendDeadlineFormProps> = ({
  subtitle,
  children,
  validate,
  isPending,
  onExtend,
}) => (
  <Form<FormValues>
    onSubmit={({ due_at }) => onExtend(new Date(due_at).toISOString())}
    render={({ handleSubmit, invalid }) => (
      <form onSubmit={handleSubmit}>
        <ModalDialog
          title={translate('Extend deadline')}
          subtitle={subtitle}
          footer={
            <>
              <CloseDialogButton disabled={isPending} />
              <SubmitButton
                submitting={isPending}
                disabled={invalid}
                label={translate('Save')}
              />
            </>
          }
        >
          <div className="mb-5">{children}</div>
          <DateTimeGroup
            name="due_at"
            label={translate('New deadline')}
            required
            validate={validate}
            minDate="today"
            placeholder={translate('Select date and time...')}
            spaceless
          />
        </ModalDialog>
      </form>
    )}
  />
);
