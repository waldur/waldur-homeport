import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scrollToSection } from 'waldur-ui';

import { useOpenFromRail } from './useOpenFromRail';

vi.mock('waldur-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('waldur-ui')>()),
  scrollToSection: vi.fn(),
}));

const SECTIONS = ['step-compliance', 'step-team'];
const sections: Record<string, HTMLElement> = {};

const setup = (openIds: string[] = []) => {
  const open = vi.fn();
  const isOpen = (id: string) => openIds.includes(id);
  const hook = renderHook(() => useOpenFromRail(isOpen, open));
  return { open, pick: hook.result.current, unmount: hook.unmount };
};

// What the browser fires when a section's body has slid open.
const slideEnds = (id: string, propertyName = 'grid-template-rows') =>
  sections[id].dispatchEvent(
    Object.assign(new Event('transitionend', { bubbles: true }), {
      propertyName,
    }),
  );

describe('useOpenFromRail', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(scrollToSection).mockClear();
    SECTIONS.forEach((id) => {
      const section = document.createElement('div');
      section.id = id;
      document.body.appendChild(section);
      sections[id] = section;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    Object.values(sections).forEach((section) => section.remove());
  });

  it('opens a closed section, then scrolls to it once it has slid open', () => {
    const { open, pick } = setup();
    pick('step-team');
    expect(open).toHaveBeenCalledWith('step-team');
    slideEnds('step-team', 'opacity');
    expect(scrollToSection).not.toHaveBeenCalled();
    slideEnds('step-team');
    expect(scrollToSection).toHaveBeenCalledWith('step-team', {
      offset: 100,
    });
    vi.advanceTimersByTime(1000);
    expect(scrollToSection).toHaveBeenCalledTimes(1);
  });

  it('scrolls the pane it is given instead of the window', () => {
    const { result } = renderHook(() =>
      useOpenFromRail(() => false, vi.fn(), '#pane'),
    );
    result.current('step-team');
    vi.advanceTimersByTime(1000);
    expect(scrollToSection).toHaveBeenCalledWith('step-team', {
      offset: 100,
      container: '#pane',
    });
  });

  it('scrolls after a while when the section does not slide', () => {
    const { pick } = setup();
    pick('step-team');
    vi.advanceTimersByTime(399);
    expect(scrollToSection).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(scrollToSection).toHaveBeenCalledWith('step-team', {
      offset: 100,
    });
  });

  it('leaves an open section as it is', () => {
    const { open, pick } = setup(['step-team']);
    pick('step-team');
    vi.advanceTimersByTime(1000);
    expect(open).not.toHaveBeenCalled();
    expect(scrollToSection).not.toHaveBeenCalled();
  });

  it('scrolls only to the section picked last', () => {
    const { pick } = setup(['step-team']);
    pick('step-compliance');
    // An open section picked next: the rail has scrolled there already.
    pick('step-team');
    slideEnds('step-compliance');
    vi.advanceTimersByTime(1000);
    expect(scrollToSection).not.toHaveBeenCalled();
  });

  it('keeps the place the reader scrolled to meanwhile', () => {
    const { pick } = setup();
    pick('step-team');
    window.dispatchEvent(new Event('wheel'));
    slideEnds('step-team');
    vi.advanceTimersByTime(1000);
    expect(scrollToSection).not.toHaveBeenCalled();
  });

  it('does not scroll after the page has gone', () => {
    const { pick, unmount } = setup();
    pick('step-team');
    unmount();
    slideEnds('step-team');
    vi.advanceTimersByTime(1000);
    expect(scrollToSection).not.toHaveBeenCalled();
  });
});
