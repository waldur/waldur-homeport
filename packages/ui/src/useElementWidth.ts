import {
  RefCallback,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';

// useLayoutEffect measures before paint; on a server it only warns, and there
// is nothing to measure there anyway.
const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * The width of an element (its `offsetWidth`: border box, in whole pixels),
 * kept current with a ResizeObserver. Pass the returned ref to the element.
 * The width is 0 while `enabled` is false or the element is not mounted, and
 * stays at the first measurement where ResizeObserver does not exist.
 *
 * The ref is a callback ref, so an element that mounts later (behind a
 * condition) is measured as soon as it appears.
 */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(
  enabled = true,
): readonly [RefCallback<T>, number] {
  const [element, setElement] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  const ref = useCallback<RefCallback<T>>((node) => setElement(node), []);

  useIsomorphicLayoutEffect(() => {
    if (!enabled || !element) {
      setWidth(0);
      return undefined;
    }
    const measure = () => setWidth(element.offsetWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled, element]);

  return [ref, width] as const;
}
