import {
  AssistantRuntimeProvider,
  useExternalStoreRuntime,
} from '@assistant-ui/react';
import { act, fireEvent, render } from '@testing-library/react';
import { FC, useState } from 'react';
import { describe, expect, it } from 'vitest';

import { ThreadViewport } from './ThreadViewport';

const VIEWPORT_HEIGHT = 400;

let setReply: (text: string) => void;

// Only the reply re-renders as it streams, not the viewport around it.
const Reply: FC = () => {
  const [text, setText] = useState('start');
  setReply = setText;
  return <p>{text}</p>;
};

const Harness: FC = () => {
  const runtime = useExternalStoreRuntime({
    messages: [],
    convertMessage: (message: never) => message,
    onNew: () => Promise.resolve(),
  });
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ThreadViewport>
        <Reply />
      </ThreadViewport>
    </AssistantRuntimeProvider>
  );
};

// jsdom has no layout, so the test plays the browser: it owns the content
// height, clamps scrollTop to it and fires the scroll events.
const setup = () => {
  const view = render(<Harness />);
  // The scroll container has no role or text of its own to query by.
  // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
  const viewport = view.container.querySelector<HTMLElement>(
    '.aui-thread-viewport',
  )!;
  let contentHeight = 1000;
  let top = 0;
  const scrollTo = (value: number) => {
    top = Math.max(0, Math.min(value, contentHeight - VIEWPORT_HEIGHT));
    fireEvent.scroll(viewport);
  };
  Object.defineProperties(viewport, {
    clientHeight: { get: () => VIEWPORT_HEIGHT },
    scrollHeight: { get: () => contentHeight },
    scrollTop: { get: () => top, set: scrollTo },
    scrollTo: { value: (options: ScrollToOptions) => scrollTo(options.top!) },
  });
  scrollTo(contentHeight);

  return {
    scrollTo,
    distanceToBottom: () => contentHeight - VIEWPORT_HEIGHT - top,
    grow: async (by: number) => {
      contentHeight += by;
      act(() => setReply(`height ${contentHeight}`));
      // Mutation observers report in a microtask.
      await Promise.resolve();
    },
  };
};

describe('ThreadViewport', () => {
  it('follows the reply as it grows', async () => {
    const { grow, distanceToBottom } = setup();
    await grow(300);
    expect(distanceToBottom()).toBe(0);
  });

  it('keeps following after the browser itself moves the scroll position', async () => {
    const { grow, scrollTo, distanceToBottom } = setup();
    // Safari does this when a block of the reply is swapped for another.
    scrollTo(598);
    await grow(300);
    expect(distanceToBottom()).toBe(0);
  });

  it('stays where the user scrolled up to', async () => {
    const { grow, scrollTo, distanceToBottom } = setup();
    scrollTo(550);
    await grow(300);
    expect(distanceToBottom()).toBe(350);
  });

  it('follows again once the user is back at the bottom', async () => {
    const { grow, scrollTo, distanceToBottom } = setup();
    scrollTo(550);
    scrollTo(600);
    scrollTo(598);
    await grow(300);
    expect(distanceToBottom()).toBe(0);
  });
});
