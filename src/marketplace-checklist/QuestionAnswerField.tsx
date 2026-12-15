import { ComponentProps, FC } from 'react';

import {
  RichTextAnswer,
  QuestionAnswerField as SharedQuestionAnswerField,
} from 'waldur-projects';

import { isMarkdownImageDisplayEnabled } from '@/form/markdownImageUpload';

/** waldur-projects' rich text answer, with images where the portal's
 * features show them. */
export const PortalRichTextAnswer: FC<any> = (props) => (
  <RichTextAnswer {...props} showImages={isMarkdownImageDisplayEnabled()} />
);

const PORTAL_COMPONENTS = { rich_text: PortalRichTextAnswer };

type SharedProps = ComponentProps<typeof SharedQuestionAnswerField>;

/**
 * waldur-projects' question field, with the portal's rich text editor for
 * rich text questions (the package falls back to a plain text area).
 * `components` replaces the field of other types still.
 */
export const QuestionAnswerField = ({
  question,
  name,
  components,
  ...props
}: SharedProps) => (
  <SharedQuestionAnswerField
    question={question}
    name={name}
    components={
      components ? { ...PORTAL_COMPONENTS, ...components } : PORTAL_COMPONENTS
    }
    {...props}
  />
);
