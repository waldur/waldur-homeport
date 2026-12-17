import { FC, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { LoadingSpinner } from 'waldur-ui';

// Loaded when a rich text question is first shown: most forms have none.
const MarkdownEditor = lazy(
  () => import('waldur-form/src/markdown/MarkdownEditor'),
);

/**
 * A rich text answer in the markdown editor applicants get.
 *
 * The editor reads its markdown once, when it mounts: an answer that arrives
 * later (the saved one, loaded after the field is drawn) or is set from
 * outside starts a new editor with it.
 *
 * It also reports the markdown again, rewritten in its own style (bullets,
 * blank lines), as soon as it loads it; that rewrite is not the respondent's
 * change, so the answer keeps the text it was saved with until they edit it.
 */
export const RichTextAnswer: FC<any> = ({ input, meta, ...props }) => {
  const edited = useRef(input.value ?? '');
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    if ((input.value ?? '') !== edited.current) {
      edited.current = input.value ?? '';
      setLoaded((count) => count + 1);
    }
  }, [input.value]);
  // Invalid once the respondent has edited it, left it or submitted the form:
  // a text over its limit shows so as it is typed, and an empty required one
  // is not flagged before anyone has been at it.
  const invalid =
    !props.disabled &&
    typeof meta?.error === 'string' &&
    Boolean(meta.modified || meta.touched || meta.submitFailed);
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <MarkdownEditor
        key={loaded}
        {...props}
        invalid={invalid}
        onBlur={() => input.onBlur?.()}
        input={{
          ...input,
          onChange: (markdown: string, initialMarkdownNormalize?: boolean) => {
            if (initialMarkdownNormalize) return;
            edited.current = markdown ?? '';
            input.onChange(markdown);
          },
        }}
      />
    </Suspense>
  );
};
