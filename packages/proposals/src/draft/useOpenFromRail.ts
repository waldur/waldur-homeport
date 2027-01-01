import { useCallback, useEffect, useRef } from 'react';
import { ScrollContainer, scrollToSection } from 'waldur-ui';

// Where the rail itself scrolls a section's header to: ScrollSpyNav's
// default offset, which FormSteps keeps.
const RAIL_SCROLL_OFFSET = 100;

// An AccordionCard's body slides open over 250 ms by transitioning its grid
// rows. Waited for past that only when no slide ends -- reduced motion, a
// section that is not an AccordionCard.
const SLIDE_PROPERTY = 'grid-template-rows';
const SLIDE_FALLBACK_MS = 400;

// What the reader does to scroll the page themselves.
const USER_SCROLL_EVENTS = ['wheel', 'touchstart', 'keydown'] as const;

/**
 * Picking a section in a page's rail (FormSteps' `onSelect`). The rail
 * scrolls to the section's header itself; this opens the section as well,
 * and once it has slid open scrolls to the header again. The first scroll
 * stops short where the page could not scroll that far while the section was
 * closed -- the last section of a short page -- and the opened body makes
 * the room. A section already open is left as it is, and a reader who
 * scrolls in the meantime keeps their place.
 *
 * `container`: what scrolls, where it is not the window; keep it stable.
 */
export const useOpenFromRail = (
  isOpen: (id: string) => boolean,
  open: (id: string) => void,
  container?: ScrollContainer,
) => {
  const cancelPending = useRef<() => void>(undefined);
  useEffect(() => () => cancelPending.current?.(), []);
  return useCallback(
    (id: string) => {
      // A later pick wins: the earlier section must not pull the page back.
      cancelPending.current?.();
      if (isOpen(id)) return;
      open(id);

      const section = document.getElementById(id);
      const cancel = () => {
        clearTimeout(timer);
        section?.removeEventListener('transitionend', onSlideEnd);
        USER_SCROLL_EVENTS.forEach((type) =>
          window.removeEventListener(type, cancel),
        );
        if (cancelPending.current === cancel) cancelPending.current = undefined;
      };
      const scroll = () => {
        cancel();
        scrollToSection(id, { offset: RAIL_SCROLL_OFFSET, container });
      };
      function onSlideEnd(event: TransitionEvent) {
        if (event.propertyName === SLIDE_PROPERTY) scroll();
      }
      section?.addEventListener('transitionend', onSlideEnd);
      USER_SCROLL_EVENTS.forEach((type) =>
        window.addEventListener(type, cancel, { passive: true }),
      );
      const timer = setTimeout(scroll, SLIDE_FALLBACK_MS);
      cancelPending.current = cancel;
    },
    [isOpen, open, container],
  );
};
