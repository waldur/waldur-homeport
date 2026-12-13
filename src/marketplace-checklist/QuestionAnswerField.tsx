import { ComponentProps, FC, useEffect, useRef, useState } from 'react';

import { QuestionAnswerField as SharedQuestionAnswerField } from 'waldur-projects';

import MarkdownEditor from '@/form/MarkdownEditor';

/**
 * The portal's rich text editor for an answer.
 *
 * The editor reads its markdown once, when it mounts: an answer that arrives
 * later (the saved one, loaded after the field is drawn) or is set from
 * outside starts a new editor with it.
 *
 * It also reports the markdown again, rewritten in its own style (bullets,
 * blank lines), as soon as it loads it; that rewrite is not the respondent's
 * change, so the answer keeps the text it was saved with until they edit it.
 */
const RichTextAnswer: FC<any> = ({ input, ...props }) => {
  const edited = useRef(input.value ?? '');
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    if ((input.value ?? '') !== edited.current) {
      edited.current = input.value ?? '';
      setLoaded((count) => count + 1);
    }
  }, [input.value]);
  return (
    <MarkdownEditor
      key={loaded}
      {...props}
      input={{
        ...input,
        onChange: (markdown: string, initialMarkdownNormalize?: boolean) => {
          if (initialMarkdownNormalize) return;
          edited.current = markdown ?? '';
          input.onChange(markdown);
        },
      }}
    />
  );
};

const PORTAL_COMPONENTS = { rich_text: RichTextAnswer };

type SharedProps = ComponentProps<typeof SharedQuestionAnswerField>;

/**
 * waldur-projects' question field, with the portal's rich text editor for
 * rich text questions (the package falls back to a plain text area, so the
 * micro-apps need not carry the editor). `components` replaces the field of
 * other types still.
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
