import { act, render, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { useElementSize } from './useElementSize';

it('observes from the window the element was moved to', () => {
  const observers: string[] = [];
  const observerOf = (name: string) =>
    class {
      observe() {
        observers.push(name);
      }
      disconnect() {}
    };
  vi.stubGlobal('ResizeObserver', observerOf('page'));
  const frame = document.createElement('iframe');
  document.body.appendChild(frame);
  (frame.contentWindow as any).ResizeObserver = observerOf('popup');
  const el = document.createElement('div');
  document.body.appendChild(el);
  const Probe = ({ view }: { view: typeof window }) => {
    useElementSize(el, view);
    return null;
  };

  const { rerender } = render(<Probe view={window} />);
  act(() => {
    frame.contentDocument!.body.appendChild(el);
  });
  rerender(<Probe view={frame.contentWindow as typeof window} />);
  expect(observers).toEqual(['page', 'popup']);
  vi.unstubAllGlobals();
});

it('follows the size of the element', () => {
  let resized = () => {};
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  const el = document.createElement('div');
  const resize = (clientWidth: number, clientHeight: number) =>
    Object.defineProperties(el, {
      clientWidth: { value: clientWidth, configurable: true },
      clientHeight: { value: clientHeight, configurable: true },
    });
  resize(800, 500);
  const { result } = renderHook(() => useElementSize(el));
  expect(result.current).toEqual({ width: 800, height: 500 });
  resize(560, 300);
  act(() => resized());
  expect(result.current).toEqual({ width: 560, height: 300 });
  vi.unstubAllGlobals();
});
