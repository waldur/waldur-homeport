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

/**
 * The id of the error ChecklistQuestionInput shows under its question's
 * answer (`answerErrorId`), for the field that answers it to be described
 * by: undefined where nothing renders one, a bare QuestionAnswerField say.
 */
export const AnswerErrorIdContext = createContext<string | undefined>(
  undefined,
);
