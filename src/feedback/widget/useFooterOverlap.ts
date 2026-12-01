import { useEffect, useState } from 'react';

/**
 * How much of the page footer is on screen, in px, so a control parked in
 * the bottom corner can sit above it instead of covering its links.
 */
export const useFooterOverlap = (enabled: boolean) => {
  const [overlap, setOverlap] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const footer = document.querySelector('[data-slot="app-footer"]');
        const top = footer?.getBoundingClientRect().top ?? Infinity;
        setOverlap(Math.max(0, Math.round(window.innerHeight - top)));
      });
    };
    measure();
    // The page grows as its data loads, which moves the footer without a
    // scroll or resize. It scrolls inside a container, so the body keeps the
    // viewport's size: watch what sits next to the footer instead.
    const observer = new ResizeObserver(measure);
    const footer = document.querySelector('[data-slot="app-footer"]');
    [footer?.parentElement, footer?.previousElementSibling]
      .filter(Boolean)
      .forEach((element) => observer.observe(element));
    // Room above the footer for the control, so at the end of the page it
    // covers nothing (see AppFooter).
    document.body.dataset.feedbackLauncher = '';
    // Capture: the page may scroll inside a container, not the window.
    document.addEventListener('scroll', measure, {
      capture: true,
      passive: true,
    });
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      delete document.body.dataset.feedbackLauncher;
      document.removeEventListener('scroll', measure, { capture: true });
      window.removeEventListener('resize', measure);
    };
  }, [enabled]);
  return overlap;
};
