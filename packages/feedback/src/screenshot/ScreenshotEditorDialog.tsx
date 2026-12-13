import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowUpRightIcon,
  CropIcon,
  EyeSlashIcon,
  RectangleIcon,
  TextTIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import {
  CSSProperties,
  FC,
  Fragment,
  KeyboardEvent,
  PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getChartThemeColors } from 'waldur-charts';
import { getCssVar } from 'waldur-design-tokens';
import { translate } from 'waldur-i18n-runtime';
import { AlertItem, BaseButton, Input, ModalDialog, useModal } from 'waldur-ui';

import {
  distanceToArrow,
  drawMarks,
  flatten,
  getBounds,
  getCrop,
  getStroke,
  Mark,
  MarkColors,
  MarkTool,
  normalize,
  resizeMark,
} from './marks';

export interface ScreenshotEditorResolve {
  image: Blob;
  /** Marks to start with, such as the element the user pointed at. */
  marks?: Mark[];
  /** The pointed-at element, in image pixels, to warn if a crop cuts it. */
  focus?: Mark;
  onDone: (screenshot: Blob) => void;
  /** Also called when the dialog is closed without Done. */
  onCancel: () => void;
}

const getColors = (): MarkColors => {
  const theme = getChartThemeColors();
  return {
    highlight: getCssVar('--bg-brand-solid'),
    arrow: theme.danger,
    text: theme.danger,
    // Hidden areas stay dark in either theme.
    hide: getCssVar('--color-gray-900'),
    dim: theme.shadow(0.35),
  };
};

/** What a press on the picture does: draw, move a mark, or pull a handle. */
type Gesture =
  | { kind: 'draw' }
  | {
      kind: 'move';
      index: number;
      startX: number;
      startY: number;
      origin: Mark;
    }
  | { kind: 'handle'; index: number; handle: number; origin: Mark };

// A crop is picked by its edge only, so the marks inside it stay usable; so
// is a highlight while another tool is on, to type or draw inside it.
const isNearEdge = (
  box: { x: number; y: number; w: number; h: number },
  x: number,
  y: number,
  reach: number,
) => {
  const inside =
    x >= box.x - reach &&
    x <= box.x + box.w + reach &&
    y >= box.y - reach &&
    y <= box.y + box.h + reach;
  const deep =
    x > box.x + reach &&
    x < box.x + box.w - reach &&
    y > box.y + reach &&
    y < box.y + box.h - reach;
  return inside && !deep;
};

/**
 * The points a selected mark can be pulled by, in image pixels: an arrow's
 * two ends, a box's four corners. A label is only moved.
 */
const getHandles = (mark: Mark) => {
  if (mark.tool === 'arrow') {
    return [
      { x: mark.x, y: mark.y },
      { x: mark.x + mark.w, y: mark.y + mark.h },
    ];
  }
  if (mark.tool === 'text') return [];
  return [
    { x: mark.x, y: mark.y },
    { x: mark.x + mark.w, y: mark.y },
    { x: mark.x, y: mark.y + mark.h },
    { x: mark.x + mark.w, y: mark.y + mark.h },
  ];
};

const pullHandle = (
  origin: Mark,
  handle: number,
  x: number,
  y: number,
): Mark => {
  if (origin.tool === 'arrow') {
    return handle === 0
      ? {
          ...origin,
          x,
          y,
          w: origin.x + origin.w - x,
          h: origin.y + origin.h - y,
        }
      : { ...origin, w: x - origin.x, h: y - origin.y };
  }
  const left = handle % 2 === 0;
  const top = handle < 2;
  const right = origin.x + origin.w;
  const bottom = origin.y + origin.h;
  return normalize({
    ...origin,
    x: left ? x : origin.x,
    y: top ? y : origin.y,
    w: left ? right - x : x - origin.x,
    h: top ? bottom - y : y - origin.y,
  });
};

/**
 * Crop, highlight, point, label and hide parts of a screenshot, then burn
 * the marks into one image. Framed like the Markdown editor, with the tools
 * on a strip along the top. Marks behave as in macOS Markup: click one to
 * select it, drag it to move, drag its handles to resize, Delete removes
 * it. Keyboard: Enter adds a mark in the middle, arrow keys move the
 * selected one, Shift with an arrow resizes it, Ctrl+Z / Ctrl+Shift+Z undo
 * and redo.
 */
export const ScreenshotEditorDialog: FC<{
  resolve: ScreenshotEditorResolve;
}> = ({ resolve: { image, marks: initialMarks, focus, onDone, onCancel } }) => {
  const { closeDialog } = useModal();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const done = useRef(false);
  const gesture = useRef<Gesture>();
  const before = useRef<Mark[]>();
  const [bitmap, setBitmap] = useState<ImageBitmap>();
  const [unreadable, setUnreadable] = useState(false);
  const [tool, setTool] = useState<MarkTool>('highlight');
  // A label being typed, where the user clicked; placed on Enter or blur.
  const [typing, setTyping] = useState<{
    x: number;
    y: number;
    text: string;
  }>();
  const [marks, setMarks] = useState<Mark[]>(initialMarks ?? []);
  const [past, setPast] = useState<Mark[][]>([]);
  const [future, setFuture] = useState<Mark[][]>([]);
  const [selected, setSelected] = useState<number>();
  const [hovered, setHovered] = useState<number>();
  const [scale, setScale] = useState(1);
  const [drawing, setDrawing] = useState<Mark>();
  const [saving, setSaving] = useState(false);
  const colors = useMemo(getColors, []);
  // Selection handles: filled with the surface, outlined in brand.
  const handleFill = useMemo(() => getChartThemeColors().surface, []);
  const stroke = bitmap ? getStroke(bitmap) : 3;

  useEffect(() => {
    let cancelled = false;
    let decoded: ImageBitmap;
    createImageBitmap(image).then(
      (result) => {
        // The full-size picture is freed when the editor closes.
        decoded = result;
        if (cancelled) result.close();
        else setBitmap(result);
      },
      () => {
        // An uploaded file that is not a readable image.
        if (!cancelled) setUnreadable(true);
      },
    );
    return () => {
      cancelled = true;
      decoded?.close();
    };
  }, [image]);

  // Escape first drops a label being typed, then the selection, and only
  // then closes the dialog. The dialog hears Escape on the document before
  // the picture does, so this listens on the window, earlier still, and
  // tells the dialog to stay.
  const escapeRef = useRef<() => boolean>();
  escapeRef.current = () => {
    if (typing) {
      setTyping(undefined);
      return true;
    }
    if (selected !== undefined) {
      setSelected(undefined);
      return true;
    }
    return false;
  };
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && escapeRef.current()) {
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () =>
      window.removeEventListener('keydown', onKey, { capture: true });
  }, []);

  // Closing the editor any way but Done goes back to the feedback dialog.
  // Only an unmount that lasts counts: StrictMode (the micro-apps' dev
  // mount) unmounts and remounts every component once, which would
  // otherwise close the editor as it opens and drop the screenshot.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      setTimeout(() => {
        if (!mounted.current && !done.current) onCancel();
      });
    };
  }, []);

  const shown = drawing ? [...marks, drawing] : marks;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!bitmap || !canvas) return;
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    drawMarks(context, bitmap, shown, colors, true);
    // The selection, drawn on the preview only.
    const mark = selected === undefined ? undefined : marks[selected];
    if (!mark) return;
    const box = getBounds(context, mark, stroke);
    const pad = stroke * 2;
    context.setLineDash([stroke * 2, stroke * 2]);
    context.strokeStyle = colors.highlight;
    context.lineWidth = Math.max(1, stroke / 2);
    if (mark.tool !== 'arrow') {
      context.strokeRect(
        box.x - pad,
        box.y - pad,
        box.w + pad * 2,
        box.h + pad * 2,
      );
    }
    context.setLineDash([]);
    const size = stroke * 3;
    getHandles(mark).forEach((point) => {
      context.fillStyle = handleFill;
      context.fillRect(point.x - size / 2, point.y - size / 2, size, size);
      context.strokeRect(point.x - size / 2, point.y - size / 2, size, size);
    });
  }, [bitmap, shown, colors, selected, marks, stroke, handleFill]);

  // The remove button sits on the displayed picture, which is scaled down.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!bitmap || !canvas) return;
    const observer = new ResizeObserver(() =>
      setScale(canvas.clientWidth / bitmap.width),
    );
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [bitmap]);

  /** Every change that undo should step back over. */
  const change = (next: Mark[], from = marks) => {
    setPast((current) => [...current, from]);
    setFuture([]);
    setMarks(next);
  };
  const undo = () => {
    if (!past.length) return;
    setFuture((current) => [marks, ...current]);
    setMarks(past[past.length - 1]);
    setPast((current) => current.slice(0, -1));
    setSelected(undefined);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((current) => [...current, marks]);
    setMarks(future[0]);
    setFuture((current) => current.slice(1));
    setSelected(undefined);
  };
  const removeMark = (target: number) => {
    change(marks.filter((_, index) => index !== target));
    setSelected(undefined);
    setHovered(undefined);
  };
  const removeSelected = () => {
    if (selected !== undefined) removeMark(selected);
  };

  const toImage = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * bitmap.width,
      y: ((event.clientY - rect.top) / rect.height) * bitmap.height,
    };
  };

  /** The topmost mark under a point, if any. */
  const pick = (x: number, y: number) => {
    const context = canvasRef.current.getContext('2d');
    const reach = stroke * 3;
    for (let index = marks.length - 1; index >= 0; index--) {
      const mark = marks[index];
      if (
        mark.tool === 'crop' ||
        (mark.tool === 'highlight' && tool !== 'highlight')
      ) {
        if (isNearEdge(mark, x, y, reach)) return index;
        continue;
      }
      if (mark.tool === 'arrow') {
        if (distanceToArrow(mark, x, y) <= reach) return index;
        continue;
      }
      const box = getBounds(context, mark, stroke);
      if (
        x >= box.x - reach &&
        x <= box.x + box.w + reach &&
        y >= box.y - reach &&
        y <= box.y + box.h + reach
      ) {
        return index;
      }
    }
    return undefined;
  };

  const placeLabel = () => {
    if (typing?.text.trim()) {
      change([
        ...marks,
        {
          tool: 'text',
          x: typing.x,
          y: typing.y,
          w: 0,
          h: 0,
          text: typing.text.trim(),
        },
      ]);
      setSelected(marks.length);
    }
    setTyping(undefined);
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    // A click away from a label being typed only places it: the input's
    // blur does that, and nothing new starts.
    if (!bitmap || typing) return;
    const point = toImage(event);
    const reach = stroke * 3;
    event.currentTarget.setPointerCapture(event.pointerId);
    before.current = marks;

    // A handle of the selected mark first, then any mark, then a new one.
    const current = selected === undefined ? undefined : marks[selected];
    const handle = current
      ? getHandles(current).findIndex(
          (spot) => Math.hypot(spot.x - point.x, spot.y - point.y) <= reach,
        )
      : -1;
    if (current && handle >= 0) {
      gesture.current = {
        kind: 'handle',
        index: selected,
        handle,
        origin: current,
      };
      return;
    }
    const hit = pick(point.x, point.y);
    if (hit !== undefined) {
      setSelected(hit);
      gesture.current = {
        kind: 'move',
        index: hit,
        startX: point.x,
        startY: point.y,
        origin: marks[hit],
      };
      return;
    }
    setSelected(undefined);
    if (tool === 'text') {
      // Typed in place, like macOS Markup; the input opens where clicked.
      event.preventDefault();
      setTyping({ ...point, text: '' });
      gesture.current = undefined;
      return;
    }
    gesture.current = { kind: 'draw' };
    setDrawing({ tool, ...point, w: 0, h: 0 });
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!bitmap) return;
    const current = gesture.current;
    const point = toImage(event);
    if (!current) {
      setHovered(pick(point.x, point.y));
      return;
    }
    if (current.kind === 'draw') {
      setDrawing((mark) =>
        mark ? { ...mark, w: point.x - mark.x, h: point.y - mark.y } : mark,
      );
      return;
    }
    const next =
      current.kind === 'move'
        ? {
            ...current.origin,
            x: current.origin.x + point.x - current.startX,
            y: current.origin.y + point.y - current.startY,
          }
        : pullHandle(current.origin, current.handle, point.x, point.y);
    setMarks((list) =>
      list.map((mark, index) => (index === current.index ? next : mark)),
    );
  };

  const onPointerUp = () => {
    const current = gesture.current;
    gesture.current = undefined;
    if (!current) return;
    if (current.kind === 'draw') {
      if (drawing && (Math.abs(drawing.w) > 4 || Math.abs(drawing.h) > 4)) {
        // An arrow keeps its direction; boxes are stored the right way up.
        change(
          [...marks, drawing.tool === 'arrow' ? drawing : normalize(drawing)],
          before.current,
        );
        setSelected(marks.length);
      }
      setDrawing(undefined);
      return;
    }
    // A move or a resize is one step for undo.
    if (before.current && before.current !== marks) {
      setPast((list) => [...list, before.current]);
      setFuture([]);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (!bitmap) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) {
        redo();
      } else {
        undo();
      }
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeSelected();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const w = bitmap.width / 4;
      const h = bitmap.height / 4;
      if (tool === 'text') {
        setTyping({
          x: (bitmap.width - w) / 2,
          y: bitmap.height / 2,
          text: '',
        });
        return;
      }
      change([
        ...marks,
        { tool, x: (bitmap.width - w) / 2, y: (bitmap.height - h) / 2, w, h },
      ]);
      setSelected(marks.length);
      return;
    }
    const step = bitmap.width / 50;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move || selected === undefined) return;
    event.preventDefault();
    const mark = marks[selected];
    const next = event.shiftKey
      ? resizeMark(mark, move[0], move[1])
      : { ...mark, x: mark.x + move[0], y: mark.y + move[1] };
    change(marks.map((item, index) => (index === selected ? next : item)));
  };

  const save = async () => {
    setSaving(true);
    try {
      const blob = await flatten(bitmap, marks, colors);
      done.current = true;
      onDone(blob);
    } finally {
      setSaving(false);
    }
  };

  // The remove button shows on the mark under the pointer and on the selected one.
  const closable = hovered ?? selected;
  const closeAt = (() => {
    const mark = closable === undefined ? undefined : marks[closable];
    const canvas = canvasRef.current;
    if (!mark || !canvas || gesture.current) return undefined;
    if (mark.tool === 'arrow') {
      return { x: mark.x + mark.w, y: mark.y + mark.h };
    }
    const box = getBounds(canvas.getContext('2d'), mark, stroke);
    return { x: box.x + box.w, y: box.y };
  })();

  // A crop that leaves out the element the user pointed at: allowed, as the
  // element is still described to staff, but worth saying.
  const crop = getCrop(marks, bitmap);
  const context = canvasRef.current?.getContext('2d');
  // A box entirely outside the crop is lost from the uploaded image.
  const isOutside = (box: { x: number; y: number; w: number; h: number }) =>
    crop &&
    (box.x + box.w <= crop.x ||
      box.x >= crop.x + crop.w ||
      box.y + box.h <= crop.y ||
      box.y >= crop.y + crop.h);
  const cropsOutFocus = Boolean(focus && isOutside(focus));
  // Highlights, arrows and labels the user drew; a hidden area outside the
  // crop is gone anyway, which is fine.
  const cropsOutMarks =
    !cropsOutFocus &&
    Boolean(context) &&
    marks.some(
      (mark) =>
        (mark.tool === 'highlight' ||
          mark.tool === 'arrow' ||
          mark.tool === 'text') &&
        isOutside(
          mark.tool === 'arrow'
            ? normalize(mark)
            : getBounds(context, mark, stroke),
        ),
    );

  const toolOption = (value: MarkTool, text: string, icon: JSX.Element) => ({
    value,
    label: text,
    icon,
  });
  // Grouped like the Markdown editor's strip, a divider between groups.
  const groups = [
    [toolOption('crop', translate('Crop'), <CropIcon weight="bold" />)],
    [
      toolOption(
        'highlight',
        translate('Highlight'),
        <RectangleIcon weight="bold" />,
      ),
      toolOption(
        'arrow',
        translate('Arrow'),
        <ArrowUpRightIcon weight="bold" />,
      ),
      toolOption('text', translate('Text'), <TextTIcon weight="bold" />),
      toolOption('hide', translate('Hide'), <EyeSlashIcon weight="bold" />),
    ],
  ];
  const divider = <span className="mx-1 h-5 border-l border-secondary" />;

  return (
    <ModalDialog
      title={translate('Edit screenshot')}
      subtitle={translate(
        'Mark what your feedback is about, and hide anything you would rather not share.',
      )}
      footer={
        <>
          <BaseButton
            variant="tertiary"
            size="lg"
            className="min-w-dialog-action"
            label={translate('Cancel')}
            onClick={() => closeDialog()}
          />
          <BaseButton
            variant="primary"
            size="lg"
            className="min-w-dialog-action"
            label={translate('Done')}
            pending={saving}
            disabled={!bitmap}
            disabledReason={
              unreadable
                ? translate('The image could not be opened.')
                : translate('The screenshot is still loading.')
            }
            onClick={save}
          />
        </>
      }
    >
      {unreadable && (
        <AlertItem
          variant="error"
          className="mb-3"
          title={translate('The image could not be opened.')}
          body={translate('Cancel and choose a PNG, JPEG or WebP image.')}
        />
      )}
      {cropsOutMarks && (
        <AlertItem
          variant="warning"
          className="mb-3"
          title={translate('The crop cuts off a mark you added.')}
          body={translate(
            'Staff will only see what is inside the crop. Move the mark or widen the crop to keep it.',
          )}
        />
      )}
      {cropsOutFocus && (
        <AlertItem
          variant="warning"
          className="mb-3"
          title={translate('The crop leaves out the element you pointed at.')}
          body={translate(
            'We will still know which element you meant, but the picture will not show it.',
          )}
        />
      )}
      {/* Framed like the Markdown editor: its tools on a strip along the
          top, the picture underneath. */}
      <div className="overflow-hidden rounded-lg border border-secondary">
        <div
          role="toolbar"
          aria-label={translate('Tools')}
          className="flex flex-wrap items-center gap-1 border-b border-secondary bg-secondary p-1"
        >
          <BaseButton
            variant="tertiary-ghost"
            size="sm"
            iconNode={<ArrowCounterClockwiseIcon weight="bold" />}
            tooltip={translate('Undo')}
            disabled={!past.length}
            disabledReason={translate('Nothing to undo')}
            onClick={undo}
          />
          <BaseButton
            variant="tertiary-ghost"
            size="sm"
            iconNode={<ArrowClockwiseIcon weight="bold" />}
            tooltip={translate('Redo')}
            disabled={!future.length}
            disabledReason={translate('Nothing to redo')}
            onClick={redo}
          />
          <BaseButton
            variant="text-danger"
            size="sm"
            iconNode={<TrashIcon weight="bold" />}
            tooltip={translate('Delete selected')}
            disabled={selected === undefined}
            disabledReason={translate(
              'Click a mark on the picture to select it',
            )}
            onClick={removeSelected}
          />
          {groups.map((group, index) => (
            <Fragment key={index}>
              {divider}
              {group.map((option) => (
                <BaseButton
                  key={option.value}
                  variant="tertiary-ghost"
                  size="sm"
                  iconNode={option.icon}
                  label={option.label}
                  aria-pressed={tool === option.value}
                  className="aria-pressed:bg-tertiary"
                  onClick={() => setTool(option.value)}
                />
              ))}
            </Fragment>
          ))}
        </div>
        <div className="bg-tertiary p-3">
          <div
            className="relative mx-auto w-fit max-w-full"
            onPointerLeave={() => setHovered(undefined)}
          >
            <canvas
              ref={canvasRef}
              tabIndex={0}
              aria-label={translate(
                'Screenshot. Drag to mark an area, click a mark to select it, Delete removes it. With the keyboard, Enter adds a mark in the middle, arrow keys move it, Shift with an arrow key resizes it.',
              )}
              data-testid="screenshot-editor-canvas"
              className="block h-auto max-h-[55vh] w-auto max-w-full cursor-crosshair touch-none focus-visible:outline-2 focus-visible:outline-brand"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onKeyDown={onKeyDown}
            />
            {typing && (
              <div
                className="absolute top-[var(--y)] left-[var(--x)]"
                style={
                  {
                    '--x': `${typing.x * scale}px`,
                    '--y': `${typing.y * scale}px`,
                    // The finished label's look, so typing looks like it.
                    '--color': colors.text,
                    '--size': `${stroke * 7 * scale}px`,
                    '--pad': `${((stroke * 7) / 3) * scale}px`,
                  } as CSSProperties
                }
              >
                <Input
                  htmlSize={Math.max(typing.text.length + 1, 4)}
                  autoFocus
                  aria-label={translate('Label text')}
                  placeholder={translate('Text')}
                  value={typing.text}
                  onChange={(event) =>
                    setTyping({ ...typing, text: event.target.value })
                  }
                  onBlur={placeLabel}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      placeLabel();
                    }
                  }}
                  className="h-auto w-auto rounded-none border-0 bg-transparent p-[var(--pad)] text-[length:var(--size)] leading-none font-semibold text-[color:var(--color)] shadow-none outline-none focus:[box-shadow:none] hover:border-0 placeholder:text-quaternary"
                />
              </div>
            )}
            {closeAt && (
              <div
                className="absolute top-[var(--y)] left-[var(--x)] -translate-x-1/2 -translate-y-1/2"
                style={
                  {
                    '--x': `${closeAt.x * scale}px`,
                    '--y': `${closeAt.y * scale}px`,
                  } as CSSProperties
                }
              >
                <BaseButton
                  variant="danger"
                  size="sm"
                  iconNode={<TrashIcon weight="bold" />}
                  tooltip={translate('Remove')}
                  onClick={() => removeMark(closable)}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
