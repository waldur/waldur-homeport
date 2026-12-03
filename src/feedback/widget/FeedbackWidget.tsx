import { ChatCircleDotsIcon } from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import {
  CSSProperties,
  FC,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { BaseButton, useBreadcrumbItems, useMediaQuery } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal, useModalState } from '@/modal/actions';

import { FeedbackElement } from '../types';

import { captureContext } from './context';
import { ElementPicker } from './ElementPicker';
import { captureViewport } from './screenshot/capture';
import type { Mark } from './screenshot/marks';
import { FeedbackDraft, WidgetDialogResolve } from './types';
import { useAvailableCollector } from './useAvailableCollector';
import { useFooterOverlap } from './useFooterOverlap';

// The editor and the capture library load only when a screenshot is taken.
const ScreenshotEditorDialog = lazyComponent(() =>
  import('./screenshot/ScreenshotEditorDialog').then((module) => ({
    default: module.ScreenshotEditorDialog,
  })),
);

const SendFeedbackDialog = lazyComponent(() =>
  import('./SendFeedbackDialog').then((module) => ({
    default: module.SendFeedbackDialog,
  })),
);

/** Until the closing dialog has left the page, at most a second. */
const waitForDialogToClose = async () => {
  for (let waited = 0; waited < 1000; waited += 50) {
    if (!document.querySelector('[role="dialog"]')) break;
    await new Promise((done) => setTimeout(done, 50));
  }
  await new Promise((done) =>
    requestAnimationFrame(() => requestAnimationFrame(done)),
  );
};

let openWidget: (() => void) | null = null;

/** Opens the feedback dialog from anywhere, e.g. the user menu. */
export const openFeedbackWidget = () => openWidget?.();

const isEditable = (target: EventTarget) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * The widget's entry points (floating launcher, keyboard shortcut, the user
 * menu item through `openFeedbackWidget`) and the step where the dialog
 * steps aside to point at an element.
 */
export const FeedbackWidget: FC = () => {
  const router = useRouter();
  const { openDialog, closeDialog } = useModal();
  const { modalComponent } = useModalState();
  const { collector, customerUuid, projectUuid } = useAvailableCollector();
  const [picking, setPicking] = useState<FeedbackDraft>();
  const [capturing, setCapturing] = useState(false);
  const isWide = useMediaQuery('(min-width: 768px)');
  const crumbs = useBreadcrumbItems();
  // The header's trail, else the route's own breadcrumbs (as table titles
  // read them), so pages without a trail still say where they are.
  const getPage = () => {
    const trail = crumbs.map((crumb) => crumb.text).filter(Boolean);
    const parts = trail.length
      ? trail
      : router.globals.$current.path
          .filter((part) => part.data?.breadcrumb)
          .map((part) => part.data.breadcrumb())
          .flat()
          .filter(Boolean);
    return parts.join(' › ') || undefined;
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
        },
        captureScreenshot: async (current) => {
          // The dialog and the launcher step aside so they are not in the
          // picture.
          closeDialog();
          setCapturing(true);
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
      };
      openDialog(SendFeedbackDialog, { resolve, size: 'md' });
    },
    [collector, openDialog, closeDialog],
  );

  // Never over another dialog, nor while the widget has stepped aside.
  const busy = Boolean(picking || capturing || modalComponent);
  const open = useCallback(() => {
    if (!collector || busy) return;
    freeScreenshotUrl();
    show({
      step: 'sentiment',
      context: captureContext(router, { customerUuid, projectUuid }),
      removed: [],
    });
  }, [
    collector,
    busy,
    router,
    customerUuid,
    projectUuid,
    show,
    freeScreenshotUrl,
  ]);

  const onPick = useCallback(
    async (element: FeedbackElement) => {
      // A newly picked element is meant to be sent, even if the previous
      // one was left out on the Review step.
      const draft = {
        ...picking,
        element,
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
        event.altKey &&
        event.shiftKey &&
        event.code === 'KeyF' &&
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
  const showLauncher = Boolean(collector?.show_launcher) && isWide;
  const footerOverlap = useFooterOverlap(showLauncher);

  if (!collector) return null;

  return (
    <>
      {showLauncher && !picking && !capturing && (
        <div
          className="fixed bottom-[calc(var(--footer-overlap)+24px)] right-6 z-header print:hidden"
          style={{ '--footer-overlap': `${footerOverlap}px` } as CSSProperties}
        >
          <BaseButton
            variant="tertiary"
            iconNode={<ChatCircleDotsIcon weight="bold" />}
            tooltip={translate('Send feedback (Alt+Shift+F)')}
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
