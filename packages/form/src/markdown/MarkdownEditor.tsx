import {
  MDXEditor,
  headingsPlugin,
  listsPlugin,
  imagePlugin,
  quotePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  UndoRedo,
  BoldItalicUnderlineToggles,
  BlockTypeSelect,
  ChangeCodeMirrorLanguage,
  CodeToggle,
  CreateLink,
  InsertCodeBlock,
  InsertImage,
  InsertTable,
  InsertThematicBreak,
  ListsToggle,
  linkPlugin,
  linkDialogPlugin,
  tablePlugin,
  codeBlockPlugin,
  codeMirrorPlugin,
  markdownShortcutPlugin,
  ConditionalContents,
  Separator,
  StrikeThroughSupSubToggles,
  diffSourcePlugin,
  DiffSourceToggleWrapper,
} from '@mdxeditor/editor';
import classNames from 'classnames';
import { FC, useMemo, useRef } from 'react';
import { FieldInputProps } from 'react-final-form';
import { useAppliedTheme } from 'waldur-design-tokens/react';

import InsertLinkPopover from './InsertLinkPopover';

import '@mdxeditor/editor/style.css';
import './MarkdownEditor.css';

export interface MarkdownEditorProps {
  input?: Pick<FieldInputProps<string>, 'value'> & {
    onChange(markdown: string, initialMarkdownNormalize?: boolean): void;
  };
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
  /** Offer to insert images in the text. */
  showImages?: boolean;
  /** Stores a pasted or chosen image and resolves to its URL; without it an
   * image is inserted by URL only. */
  imageUploadHandler?: (image: File) => Promise<string>;
}

const Toolbar = ({ showImages }: { showImages: boolean }) => {
  return (
    <DiffSourceToggleWrapper>
      <ConditionalContents
        options={[
          {
            when: (editor) => editor?.editorType === 'codeblock',
            contents: () => <ChangeCodeMirrorLanguage />,
          },
          {
            fallback: () => (
              <>
                <UndoRedo />

                <Separator />
                <BoldItalicUnderlineToggles />
                <CodeToggle />

                <Separator />
                <StrikeThroughSupSubToggles />

                <Separator />
                <ListsToggle />

                <Separator />
                <BlockTypeSelect />

                <Separator />
                <CreateLink />

                {showImages && (
                  <>
                    <Separator />
                    <InsertImage />
                  </>
                )}

                <Separator />
                <InsertTable />
                <InsertThematicBreak />

                <Separator />
                <InsertCodeBlock />
              </>
            ),
          },
        ]}
      />
    </DiffSourceToggleWrapper>
  );
};

/**
 * Markdown, edited as rich text with a toolbar, or as source. The text is
 * read once, when the editor mounts (see MDXEditor).
 */
const MarkdownEditor: FC<MarkdownEditorProps> = ({
  showImages = false,
  imageUploadHandler,
  ...props
}) => {
  const initialValue = useRef(props.input?.value);
  // The portal and the micro-apps both mark <html> with the theme.
  const dark = useAppliedTheme() === 'dark';

  const plugins = useMemo(
    () => [
      toolbarPlugin({
        toolbarContents: () => <Toolbar showImages={showImages} />,
      }),
      listsPlugin(),
      quotePlugin(),
      ...(showImages
        ? [
            imagePlugin({
              imageUploadHandler,
            }),
          ]
        : []),
      headingsPlugin(),
      linkPlugin(),
      linkDialogPlugin({
        LinkDialog: () => <InsertLinkPopover />,
      }),
      tablePlugin(),
      thematicBreakPlugin(),
      codeBlockPlugin({ defaultCodeBlockLanguage: '' }),
      codeMirrorPlugin({
        codeBlockLanguages: {
          py: 'Python',
          java: 'Java',
          js: 'JavaScript',
          tsx: 'TypeScript',
          php: 'PHP',
          txt: 'Plain Text',
          '': 'Unspecified',
        },
      }),
      markdownShortcutPlugin(),
      diffSourcePlugin({
        viewMode: 'rich-text',
        readOnlyDiff: true,
        diffMarkdown: initialValue.current,
      }),
    ],
    [showImages, imageUploadHandler],
  );

  return (
    <MDXEditor
      className={classNames(props.className, {
        // MDXEditor copies the editor root's classes onto its portaled popups
        // (toolbar dialogs, link/image dialogs), so this also fixes their
        // contrast in dark mode.
        'dark-theme': dark,
      })}
      contentEditableClassName="editable-area"
      markdown={props.input?.value || ''}
      autoFocus={props.autoFocus}
      placeholder={props.placeholder}
      onChange={props.input?.onChange}
      plugins={plugins}
    />
  );
};

export default MarkdownEditor;
