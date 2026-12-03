import {
  FeedbackCollector,
  FeedbackContext,
  FeedbackElement,
  FeedbackSentiment,
} from '../types';

export type WidgetStep = 'sentiment' | 'show' | 'comment' | 'review';

/** Everything the user has entered so far, kept while the dialog steps aside. */
export interface FeedbackDraft {
  step: WidgetStep;
  sentiment?: FeedbackSentiment;
  comment?: string;
  element?: FeedbackElement;
  /** The flattened, edited image; only this is uploaded. */
  screenshot?: { blob: Blob; url: string };
  /** The last page capture failed, so an upload is offered. */
  captureFailed?: boolean;
  context: FeedbackContext;
  /** Context fields the user chose not to send. */
  removed: (keyof FeedbackContext)[];
}

export interface WidgetDialogResolve {
  collector: FeedbackCollector;
  draft: FeedbackDraft;
  pickElement: (draft: FeedbackDraft) => void;
  captureScreenshot: (draft: FeedbackDraft) => void;
  /** An image the user uploaded or pasted, opened in the editor. */
  uploadScreenshot: (draft: FeedbackDraft, image: Blob) => void;
  editScreenshot: (draft: FeedbackDraft) => void;
}
