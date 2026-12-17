import { createContext, useContext } from 'react';
import { translate } from 'waldur-i18n-runtime';

/**
 * What a form people have answered keeps, for an editor the server limits
 * (waldur-mastermind#1586). Staff are not limited.
 */
export interface AnsweredLock {
  // The question has answers: its answer type, repeating group and limits
  // stay, and its stored options cannot be removed.
  answers: boolean;
  // Its conditions stay: it has answers or is required, or is a section
  // holding such a question.
  conditions: boolean;
  // The form has answers: no question can become required.
  required: boolean;
  // Answers given while hidden from the applicant stay hidden: the question,
  // or a section holding such a question, keeps the setting
  // (waldur-mastermind#1513).
  hidden?: boolean;
}

export const NO_ANSWERED_LOCK: AnsweredLock = {
  answers: false,
  conditions: false,
  required: false,
};

export const AnsweredLockContext =
  createContext<AnsweredLock>(NO_ANSWERED_LOCK);

export const useAnsweredLock = () => useContext(AnsweredLockContext);

export const answeredReason = () =>
  translate('People have answered this question, so this cannot change.');
