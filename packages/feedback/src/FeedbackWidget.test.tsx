import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useModal } from 'waldur-ui';

import { FeedbackWidget, openFeedbackWidget } from './FeedbackWidget';
import { FeedbackCollector, FeedbackDraft, WidgetDialogResolve } from './types';

const collector = {
  uuid: 'collector',
  name: 'Pilot',
  intro: '',
  show_launcher: false,
} as FeedbackCollector;

const captureContext = () => ({ path: '/projects/' });

const lastResolve = (): WidgetDialogResolve =>
  vi.mocked(useModal().openDialog).mock.calls.at(-1)[1].resolve;

const pickFrom = (draft: FeedbackDraft) => {
  render(
    <>
      <FeedbackWidget collector={collector} captureContext={captureContext} />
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

  it('forgets an earlier failed capture once an element is picked', async () => {
    pickFrom({ step: 'show', captureFailed: true, context: {}, removed: [] });
    await userEvent.click(screen.getByTestId('target'));
    expect(lastResolve().draft.captureFailed).toBe(false);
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
