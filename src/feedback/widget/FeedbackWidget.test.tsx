import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useModal } from '@/modal/actions';

import { FeedbackWidget, openFeedbackWidget } from './FeedbackWidget';
import { FeedbackDraft, WidgetDialogResolve } from './types';

vi.mock('./useAvailableCollector', () => ({
  useAvailableCollector: () => ({
    collector: {
      uuid: 'collector',
      name: 'Pilot',
      intro: '',
      show_launcher: false,
    },
  }),
}));

vi.mock('./context', () => ({
  captureContext: () => ({ path: '/projects/' }),
}));

const lastResolve = (): WidgetDialogResolve =>
  vi.mocked(useModal().openDialog).mock.calls.at(-1)[1].resolve;

const pickFrom = (draft: FeedbackDraft) => {
  render(
    <>
      <FeedbackWidget />
      <button data-testid="target">Add to cart</button>
    </>,
  );
  act(() => openFeedbackWidget());
  act(() => lastResolve().pickElement(draft));
};

describe('FeedbackWidget', () => {
  beforeEach(() => {
    vi.mocked(useModal().openDialog).mockClear();
  });

  it('sends a newly picked element even if the previous one was left out', async () => {
    pickFrom({
      step: 'show',
      context: { path: '/projects/' },
      removed: ['element', 'browser'],
    });
    await userEvent.click(screen.getByTestId('target'));
    const { draft } = lastResolve();
    expect(draft.element.selector).toBe('[data-testid="target"]');
    expect(draft.removed).toEqual(['browser']);
  });

  it('brings the dialog back unchanged when picking is cancelled with Esc', async () => {
    const draft: FeedbackDraft = {
      step: 'show',
      context: { path: '/projects/' },
      removed: ['browser'],
    };
    pickFrom(draft);
    await userEvent.keyboard('{Escape}');
    expect(lastResolve().draft).toEqual(draft);
    expect(
      screen.queryByRole('dialog', { name: 'Point at an element' }),
    ).not.toBeInTheDocument();
  });
});
