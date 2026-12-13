import { FC, ReactNode } from 'react';

import { useAnsweredLock } from './answeredLock';

/**
 * Fields an answered question keeps (see AnsweredLock). The fieldset disables
 * the inputs, switches and radios inside; a select takes `disabled` itself.
 */
export const AnsweredFields: FC<{
  children: ReactNode;
  // Which lock applies: the question's answers, or its conditions.
  lock?: 'answers' | 'conditions';
}> = ({ children, lock = 'answers' }) => {
  const locks = useAnsweredLock();
  return (
    <fieldset disabled={locks[lock]} className="contents">
      {children}
    </fieldset>
  );
};
