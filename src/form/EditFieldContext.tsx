import { ComponentProps, FC } from 'react';

import { EditFieldProvider as BaseEditFieldProvider } from 'waldur-form';

import { useUser } from '@/workspace/hooks';

export { useEditFieldContext } from 'waldur-form';

/**
 * waldur-form's provider, told whether the signed-in user is staff, so a
 * staff-only field is editable for staff and read-only for everyone else.
 */
export const EditFieldProvider: FC<
  ComponentProps<typeof BaseEditFieldProvider>
> = (props) => {
  const user = useUser();
  return <BaseEditFieldProvider isStaff={user?.is_staff} {...props} />;
};
