import { ComponentProps } from 'react';

import { QuestionAnswerField as SharedQuestionAnswerField } from 'waldur-projects';

import MarkdownEditor from '@/form/MarkdownEditor';

const PORTAL_COMPONENTS = { rich_text: MarkdownEditor };

/**
 * waldur-projects' question field, with the portal's rich text editor for
 * rich text questions (the package falls back to a plain text area, so the
 * micro-apps need not carry the editor).
 */
export const QuestionAnswerField = ({
  question,
  name,
  ...props
}: Omit<ComponentProps<typeof SharedQuestionAnswerField>, 'components'>) => (
  <SharedQuestionAnswerField
    question={question}
    name={name}
    components={PORTAL_COMPONENTS}
    {...props}
  />
);
