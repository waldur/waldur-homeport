import { useLayoutEffect, useState } from 'react';

/**
 * The content size of an element, which `view` is the window of. The call moves
 * between windows, and an observer of the one it left stops reporting, for
 * Picture-in-Picture as soon as the page's tab is in the background.
 */
export const useElementSize = (
  el: HTMLElement | null,
  view: typeof window = window,
) => {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!el) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = el;
      setSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    };
    measure();
    const { ResizeObserver } = view;
    if (!ResizeObserver) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el, view]);
  return size;
};
