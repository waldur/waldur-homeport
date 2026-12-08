import { FC, useEffect, useRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { cn, LinkButton, SafeMarkdown } from 'waldur-ui';

/** The collector's intro, cut when long so the topics stay in view. */
export const CollectorIntro: FC<{ text: string }> = ({ text }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isLong, setIsLong] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    // 64px is max-h-16. Measured again when a picture loads.
    const measure = () => setIsLong(ref.current?.offsetHeight > 64);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="mb-5 text-sm text-quaternary">
      <div className={cn('relative', !expanded && 'max-h-16 overflow-hidden')}>
        <div ref={ref}>
          <SafeMarkdown text={text} />
        </div>
        {isLong && !expanded && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-b from-transparent to-[var(--bg-primary)]" />
        )}
      </div>
      {isLong && (
        <LinkButton
          className="mt-1.5"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? translate('Show less') : translate('Show more')}
        </LinkButton>
      )}
    </div>
  );
};
