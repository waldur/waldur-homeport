import { EnvelopeSimpleIcon } from '@phosphor-icons/react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Badge } from 'waldur-ui';

import { sanitizeHtml } from '@/core/sanitize';
import { translate } from '@/i18n';

// What the backend stores in place of a link or password the mail carried.
const REDACTED = '[removed]';
const MARK = 'data-redacted';

const RedactedMark = () => (
  <Badge
    variant="warning"
    leftIcon={<EnvelopeSimpleIcon weight="bold" />}
    shape="pill"
    tone="outline"
    tooltip={translate('This link or password works only from the email.')}
    // Spaced from the words around it, its label on their line.
    className="mx-1.5 align-[-2px]"
  >
    {translate('Email only')}
  </Badge>
);

// A removed link loses its text and target; removed text becomes a mark.
const markRedacted = (html: string) => {
  const doc = new DOMParser().parseFromString(sanitizeHtml(html), 'text/html');
  doc.querySelectorAll('a[href]').forEach((link) => {
    if (link.getAttribute('href').includes(REDACTED)) {
      const mark = doc.createElement('span');
      mark.setAttribute(MARK, '');
      link.replaceWith(mark);
    }
  });
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  texts.forEach((node) => {
    const parts = node.data.split(REDACTED);
    if (parts.length === 1) return;
    node.replaceWith(
      ...parts.flatMap((part, i) => {
        if (i === 0) return [part];
        const mark = doc.createElement('span');
        mark.setAttribute(MARK, '');
        return [mark, part];
      }),
    );
  });
  return doc.body.innerHTML;
};

const HtmlBody = ({ html }: { html: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const markup = useMemo(() => markRedacted(html), [html]);
  const [marks, setMarks] = useState<Element[]>([]);
  useLayoutEffect(() => {
    setMarks(Array.from(ref.current.querySelectorAll(`[${MARK}]`)));
  }, [markup]);
  return (
    <>
      <div
        ref={ref}
        className="rich-text"
        dangerouslySetInnerHTML={{ __html: markup }}
      />
      {marks.map((mark, i) => createPortal(<RedactedMark />, mark, i))}
    </>
  );
};

const TextBody = ({ text }: { text: string }) => (
  <p className="whitespace-pre-wrap">
    {text
      .split(REDACTED)
      .flatMap((part, i) =>
        i === 0 ? [part] : [<RedactedMark key={i} />, part],
      )}
  </p>
);

/** The mail as sent, with each removed link or password marked in place. */
export const MailBody = ({ html, text }: { html: string; text: string }) =>
  html ? <HtmlBody html={html} /> : <TextBody text={text} />;
