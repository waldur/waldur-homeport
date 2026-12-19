import { ThreadPrimitive } from '@assistant-ui/react';
import { FC, PropsWithChildren, useEffect, useRef } from 'react';

// When one block of a reply replaces another, Safari moves the scroll position
// up by 2px. assistant-ui takes that for the user scrolling up and stops
// following the reply. Kept small: a larger tolerance would pull back a user
// who scrolls up slowly.
const BOTTOM_TOLERANCE_PX = 4;

const useFollowReply = () => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = ref.current;
    if (!viewport) return;
    let atBottom = true;

    const onScroll = () => {
      atBottom =
        viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <=
        BOTTOM_TOLERANCE_PX;
    };
    const observer = new MutationObserver(() => {
      if (atBottom) viewport.scrollTop = viewport.scrollHeight;
    });

    viewport.addEventListener('scroll', onScroll);
    observer.observe(viewport, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => {
      viewport.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, []);

  return ref;
};

export const ThreadViewport: FC<PropsWithChildren> = ({ children }) => {
  const ref = useFollowReply();
  return (
    <ThreadPrimitive.Viewport ref={ref} className="aui-thread-viewport">
      {children}
    </ThreadPrimitive.Viewport>
  );
};
