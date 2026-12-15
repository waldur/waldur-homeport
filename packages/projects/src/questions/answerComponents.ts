import { ComponentType, createContext } from 'react';
import { QuestionTypeEnum } from 'waldur-js-client';

/** Fields that replace QuestionAnswerField's default for a question type. */
export type AnswerComponents = Partial<
  Record<QuestionTypeEnum, ComponentType<any>>
>;

/**
 * The fields a form's questions are answered in, for every question field
 * under it: a repeating group's cells included, which a prop would have to
 * be passed down to. A field's own `components` still win.
 */
export const AnswerComponentsContext = createContext<AnswerComponents>({});
