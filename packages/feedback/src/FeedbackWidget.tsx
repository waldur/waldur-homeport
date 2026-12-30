import { ChatCircleDotsIcon } from '@phosphor-icons/react';
import {
  ComponentType,
  CSSProperties,
  FC,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { translate } from 'waldur-i18n-runtime';
import { ErrorBoundary } from 'waldur-telemetry';
import {
  BaseButton,
  CloseDialogButton,
  cn,
  ConfirmModalRoot,
  formatShortcut,
  LoadingSpinner,
  matchesShortcut,
  ModalDialog,
  ModalProvider,
  ModalRoot,
  Shortcut,
  useBreadcrumbItems,
  useMediaQuery,
  useModal,
  useModalState,
} from 'waldur-ui';

import { ElementPicker } from './ElementPicker';
import { captureViewport, loadCaptureLibrary } from './screenshot/capture';
import type { Mark } from './screenshot/marks';
import {
  FeedbackCollector,
  FeedbackContext,
  FeedbackDraft,
  FeedbackElement,
  WidgetDialogResolve,
} from './types';
import { useFooterOverlap } from './useFooterOverlap';

/**
 * A dialog whose code loads when it is first opened. A chunk that fails to
 * load (a deploy replaced it, the network dropped) shows a message in the
 * dialog, and the next opening tries again.
 */
const lazyDialog = <T,>(
  load: () => Promise<{ default: ComponentType<T> }>,
): FC<T> & { preload: () => void } => {
  const create = () =>
    lazy(() =>
      load().catch((error) => {
        Lazy = create();
        throw error;
      }),
    );
  let Lazy = create();
  const LazyDialog = (props: T) => (
    <ErrorBoundary
      fallback={
        <ModalDialog
          title={translate('Unable to open the dialog')}
          footer={<CloseDialogButton />}
        >
          {translate('Reload the page and try again.')}
        </ModalDialog>
      }
    >
      <Suspense fallback={<LoadingSpinner />}>
        <Lazy {...(props as any)} />
      </Suspense>
    </ErrorBoundary>
  );
  // Fetches the code ahead of the first opening; a failure is left to it.
  LazyDialog.preload = () => {
    load().catch(() => undefined);
  };
  return LazyDialog;
};

// The editor and the capture library load only when a screenshot is taken.
const ScreenshotEditorDialog = lazyDialog(() =>
  import('./screenshot/ScreenshotEditorDialog').then((module) => ({
    default: module.ScreenshotEditorDialog,
  })),
);

const SendFeedbackDialog = lazyDialog(() =>
  import('./SendFeedbackDialog').then((module) => ({
    default: module.SendFeedbackDialog,
  })),
);

/** Opens the widget, wherever focus is: Alt+Shift+F, ⌥⇧F on macOS. */
export const FEEDBACK_SHORTCUT: Shortcut = { alt: true, shift: true, key: 'F' };

/** The shortcut as the user's keyboard names it. */
export const getFeedbackShortcutHint = () => formatShortcut(FEEDBACK_SHORTCUT);

/**
 * Until the closing dialog has left the screen, at most a second. A dialog
 * still fading out is drawn; closed menus and popovers stay in the page with
 * role="dialog" but are not drawn, and are not waited for.
 */
const isDialogOnScreen = () =>
  Array.from(document.querySelectorAll('[role="dialog"]')).some(
    (element) => element.getClientRects().length > 0,
  );

const waitForDialogToClose = async () => {
  for (let waited = 0; waited < 1000; waited += 50) {
    if (!isDialogOnScreen()) break;
    await new Promise((done) => setTimeout(done, 50));
  }
  await new Promise((done) =>
    requestAnimationFrame(() => requestAnimationFrame(done)),
  );
};

/** The capture library and the editor, fetched ahead of their first use. */
const preloadScreenshotTools = () => {
  loadCaptureLibrary().catch(() => undefined);
  ScreenshotEditorDialog.preload();
};

let openWidget: (() => void) | null = null;

/** Opens the feedback dialog from anywhere, e.g. the user menu. */
export const openFeedbackWidget = () => openWidget?.();

const isEditable = (target: EventTarget) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

export interface FeedbackWidgetProps {
  /** The collector the user may send feedback to; none, no widget. */
  collector: FeedbackCollector | null;
  /** What the report carries besides the user's words, taken on opening. */
  captureContext: () => FeedbackContext;
  /** The page's name when the header shows no breadcrumb trail. */
  getFallbackPage?: () => string | undefined;
  /** Whether the collector's floating button may show; the apps have a
   * button of their own in the top bar. */
  allowLauncher?: boolean;
  /** Called once a report has been sent. */
  onSent?: () => void;
}

/**
 * The widget's entry points (floating launcher, keyboard shortcut, the user
 * menu item through `openFeedbackWidget`) and the step where the dialog
 * steps aside to point at an element, over any open dialog.
 */
export const FeedbackWidget: FC<FeedbackWidgetProps> = (props) => {
  const { modalComponent } = useModalState();
  return (
    <ModalProvider isolated>
      <FeedbackWidgetInner {...props} overDialog={Boolean(modalComponent)} />
      <ModalRoot />
      <ConfirmModalRoot />
    </ModalProvider>
  );
};

const FeedbackWidgetInner: FC<
  FeedbackWidgetProps & { overDialog: boolean }
> = ({
  collector,
  captureContext,
  getFallbackPage,
  allowLauncher = true,
  onSent,
  overDialog,
}) => {
  const { openDialog, closeDialog } = useModal();
  const { modalComponent } = useModalState();
  const [picking, setPicking] = useState<FeedbackDraft>();
  const [capturing, setCapturing] = useState(false);
  const isWide = useMediaQuery('(min-width: 768px)');
  const crumbs = useBreadcrumbItems();
  // The header's trail, else the host's own name for the page, so pages
  // without a trail still say where they are.
  const getPage = () => {
    const trail = crumbs.map((crumb) => crumb.text).filter(Boolean);
    return trail.length ? trail.join(' › ') : getFallbackPage?.() || undefined;
  };
  const editRef =
    useRef<(draft: FeedbackDraft, image: Blob, marks?: Mark[]) => void>();
  // The edited screenshot's preview URL. A draft that is sent or closed
  // leaves it behind, so it is freed when the next draft starts.
  const screenshotUrl = useRef<string>();
  const freeScreenshotUrl = useCallback(() => {
    if (screenshotUrl.current) URL.revokeObjectURL(screenshotUrl.current);
    screenshotUrl.current = undefined;
  }, []);
  useEffect(() => freeScreenshotUrl, [freeScreenshotUrl]);

  const show = useCallback(
    (draft: FeedbackDraft) => {
      const edit = (current: FeedbackDraft, image: Blob, marks?: Mark[]) =>
        openDialog(ScreenshotEditorDialog, {
          size: 'xl',
          resolve: {
            image,
            marks,
            focus: marks?.[0],
            onDone: (blob: Blob) => {
              if (current.screenshot)
                URL.revokeObjectURL(current.screenshot.url);
              const url = URL.createObjectURL(blob);
              screenshotUrl.current = url;
              show({
                ...current,
                captureFailed: false,
                screenshot: { blob, url },
              });
            },
            onCancel: () => show(current),
          },
        });
      editRef.current = edit;
      const resolve: WidgetDialogResolve = {
        collector,
        draft,
        pickElement: (current) => {
          closeDialog();
          setPicking(current);
          // While the user points, so the screenshot has nothing to load.
          if (collector.allow_screenshots) preloadScreenshotTools();
        },
        captureScreenshot: async (current) => {
          // The dialog and the launcher step aside so they are not in the
          // picture.
          closeDialog();
          setCapturing(true);
          preloadScreenshotTools();
          await waitForDialogToClose();
          try {
            edit(current, await captureViewport());
          } catch {
            show({ ...current, captureFailed: true });
          } finally {
            setCapturing(false);
          }
        },
        uploadScreenshot: (current, image) => edit(current, image),
        editScreenshot: (current) => edit(current, current.screenshot.blob),
        onSent,
      };
      openDialog(SendFeedbackDialog, { resolve, size: 'md' });
    },
    [collector, openDialog, closeDialog, onSent],
  );

  // Never twice, nor while the widget has stepped aside.
  const busy = Boolean(picking || capturing || modalComponent);
  const open = useCallback(() => {
    if (!collector || busy) return;
    freeScreenshotUrl();
    show({
      step: 'sentiment',
      context: captureContext(),
      removed: [],
    });
  }, [collector, busy, captureContext, show, freeScreenshotUrl]);

  const onPick = useCallback(
    async (element: FeedbackElement) => {
      // A newly picked element is meant to be sent, even if the previous
      // one was left out on the Review step.
      const draft = {
        ...picking,
        element,
        captureFailed: false,
        removed: picking.removed.filter((key) => key !== 'element'),
      };
      // Where screenshots are allowed, the pick also takes one, with the
      // element already highlighted; the editor lets the user adjust it.
      if (!collector.allow_screenshots || !isWide) {
        setPicking(undefined);
        show(draft);
        return;
      }
      setCapturing(true);
      setPicking(undefined);
      // Let the picker's outline leave the page first.
      await waitForDialogToClose();
      try {
        const image = await captureViewport();
        const scale = window.devicePixelRatio || 1;
        const highlight: Mark = {
          tool: 'highlight',
          x: (element.box.x - window.scrollX) * scale,
          y: (element.box.y - window.scrollY) * scale,
          w: element.box.width * scale,
          h: element.box.height * scale,
        };
        editRef.current(draft, image, [highlight]);
      } catch {
        show({ ...draft, captureFailed: true });
      } finally {
        setCapturing(false);
      }
    },
    [picking, show, collector, isWide],
  );
  const onCancelPick = useCallback(() => {
    setPicking(undefined);
    show(picking);
  }, [picking, show]);

  useEffect(() => {
    openWidget = collector ? open : null;
    return () => {
      openWidget = null;
    };
  }, [collector, open]);

  useEffect(() => {
    if (!collector) return;
    const onKey = (event: KeyboardEvent) => {
      if (
        matchesShortcut(event, FEEDBACK_SHORTCUT) &&
        !isEditable(event.target)
      ) {
        event.preventDefault();
        open();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [collector, open]);

  // On a phone the floating button would cover row actions and the pager;
  // the user menu's entry is there instead.
  const showLauncher =
    allowLauncher && Boolean(collector?.show_launcher) && isWide;
  const footerOverlap = useFooterOverlap(showLauncher);

  if (!collector) return null;

  return (
    <>
      {showLauncher && !busy && (
        // Above an open dialog, whose outside press would close it.
        <div
          className={cn(
            'pointer-events-auto fixed bottom-[calc(var(--footer-overlap)+24px)] print:hidden',
            overDialog
              ? // In the corner, over the backdrop: the dialog covers any open
                // drawer, and moving past it would put the launcher on the
                // dialog's content.
                'right-6 z-confirm-backdrop'
              : // Beside an open drawer (--layout-open-drawer-width), not under it.
                'right-[calc(var(--layout-open-drawer-width,0px)+24px)] z-header',
          )}
          style={{ '--footer-overlap': `${footerOverlap}px` } as CSSProperties}
          // Opening it leaves a floating drawer open.
          data-drawer-keep-open
          onPointerDown={(event) => event.stopPropagation()}
        >
          <BaseButton
            variant="tertiary"
            size="lg"
            iconNode={<ChatCircleDotsIcon weight="bold" />}
            tooltip={translate('Send feedback ({shortcut})', {
              shortcut: getFeedbackShortcutHint(),
            })}
            onClick={open}
          />
        </div>
      )}
      {picking && (
        <ElementPicker
          page={getPage()}
          onPick={onPick}
          onCancel={onCancelPick}
        />
      )}
    </>
  );
};
