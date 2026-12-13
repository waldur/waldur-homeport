import { useLayoutEffect, useState } from 'react';

const WIDE = '(min-width: 1024px)';
const GAP = 16;
const MIN_HEIGHT = 320;

/**
 * Ends a sticky side panel at the bottom of the window wherever the page is
 * scrolled, so its buttons stay in view. Below the wide layout the panel
 * keeps its own height. Returns the panel's ref: a callback, as the panel
 * may appear only once the page has loaded.
 */
export const useFitToWindow = () => {
  const [element, setElement] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!element || !window.matchMedia) {
      return;
    }
    const wide = window.matchMedia(WIDE);
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        element.style.height = wide.matches
          ? `${Math.max(MIN_HEIGHT, window.innerHeight - element.getBoundingClientRect().top - GAP)}px`
          : '';
      });
    };
    fit();
    // Capture: the page may scroll inside a container, not the window.
    window.addEventListener('scroll', fit, true);
    window.addEventListener('resize', fit);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', fit, true);
      window.removeEventListener('resize', fit);
    };
  }, [element]);
  return setElement;
};
