import Markdown, { RuleType } from 'markdown-to-jsx/react';
import { FC } from 'react';

import { UNTRUSTED_MARKDOWN_OPTIONS } from '@/ai-assistant/components/shared/untrustedMarkdown';
import { UIBlockProps } from '@/ai-assistant/lib/types';

export const MarkdownBlock: FC<UIBlockProps> = ({ block }) => {
  return (
    <div className="aui-md rich-text">
      <Markdown
        options={{
          // Model output: raw HTML as text, no images loaded, external hosts shown.
          ...UNTRUSTED_MARKDOWN_OPTIONS,
          // Disable code block rendering in a text block.
          renderRule: (next, node, _, state) => {
            if (node.type === RuleType.codeBlock) {
              return <p key={state.key}>{String.raw`${node.text}`}</p>;
            }

            return next();
          },
        }}
      >
        {block.content}
      </Markdown>
    </div>
  );
};
