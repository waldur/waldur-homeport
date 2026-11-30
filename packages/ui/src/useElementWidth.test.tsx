import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useElementWidth } from './useElementWidth';

let observers: { callback: () => void; disconnect: ReturnType<typeof vi.fn> }[];

class FakeResizeObserver {
  disconnect = vi.fn();
  constructor(callback: () => void) {
    observers.push({ callback, disconnect: this.disconnect });
  }
  observe() {}
  unobserve() {}
}

const setOffsetWidth = (element: HTMLElement, width: number) =>
  Object.defineProperty(element, 'offsetWidth', {
    value: width,
    configurable: true,
  });

const Probe = ({ enabled = true, show = true, initial = 120 }) => {
  const [ref, width] = useElementWidth<HTMLDivElement>(enabled);
  return (
    <>
      {show && (
        <div
          ref={(node) => {
            if (node) setOffsetWidth(node, initial);
            ref(node);
          }}
          data-testid="box"
        />
      )}
      <output>{width}</output>
    </>
  );
};

describe('useElementWidth', () => {
  const original = globalThis.ResizeObserver;

  beforeEach(() => {
    observers = [];
    globalThis.ResizeObserver =
      FakeResizeObserver as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    globalThis.ResizeObserver = original;
  });

  it('measures the element when it mounts', () => {
    render(<Probe />);
    expect(screen.getByRole('status')).toHaveTextContent('120');
  });

  it('follows the element as it resizes', () => {
    render(<Probe />);
    setOffsetWidth(screen.getByTestId('box'), 64);
    act(() => observers[observers.length - 1].callback());
    expect(screen.getByRole('status')).toHaveTextContent('64');
  });

  it('is 0 while disabled, and stops observing', () => {
    const { rerender } = render(<Probe />);
    const observer = observers[observers.length - 1];
    rerender(<Probe enabled={false} />);
    expect(screen.getByRole('status')).toHaveTextContent('0');
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it('measures an element that mounts later', () => {
    const { rerender } = render(<Probe show={false} />);
    expect(screen.getByRole('status')).toHaveTextContent('0');
    rerender(<Probe show initial={80} />);
    expect(screen.getByRole('status')).toHaveTextContent('80');
  });

  it('measures once without ResizeObserver', () => {
    // A browser without ResizeObserver.
    globalThis.ResizeObserver = undefined;
    render(<Probe />);
    expect(screen.getByRole('status')).toHaveTextContent('120');
  });
});
