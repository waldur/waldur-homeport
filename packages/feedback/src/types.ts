// waldur-js-client is deliberately absent from this package's package.json —
// see the comment on the same import in packages/api-client/src/requestHelpers.ts.
import type { FeedbackCollectorPublic } from 'waldur-js-client';

export type FeedbackCollector = FeedbackCollectorPublic;

export type FeedbackSentiment = 'positive' | 'negative' | 'idea';

export interface FeedbackElement {
  selector: string;
  /** What the user sees, e.g. “Save changes” button; the selector is for staff. */
  label?: string;
  /** The page's breadcrumb trail when it was picked, e.g. Marketplace › Virtual machine. */
  page?: string;
  box: { x: number; y: number; width: number; height: number };
}

/** What a report carries besides the user's words; each field can be left out. */
export interface FeedbackContext {
  /** The micro-app the report was sent from. */
  micro_app?: string;
  route_name?: string;
  route_params?: Record<string, string>;
  path?: string;
  frontend_version?: string;
  browser?: string;
  viewport?: string;
  locale?: string;
  theme?: string;
  customer_uuid?: string;
  project_uuid?: string;
  sentry_event_id?: string;
  element?: FeedbackElement;
}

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
  /** Called once the report has been sent. */
  onSent?: () => void;
}
