/** Drawing and flattening the marks of the screenshot editor. */

export type MarkTool = 'crop' | 'highlight' | 'arrow' | 'text' | 'hide';

/** In image pixels. An arrow runs from (x, y) to (x + w, y + h). */
export interface Mark {
  tool: MarkTool;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
}

export interface MarkColors {
  highlight: string;
  arrow: string;
  text: string;
  hide: string;
  dim: string;
}

/** The longest side of the uploaded image. */
export const MAX_SIDE = 1920;

/** A box dragged up or to the left, with a positive size. */
export const normalize = (mark: Mark): Mark => ({
  ...mark,
  x: Math.min(mark.x, mark.x + mark.w),
  y: Math.min(mark.y, mark.y + mark.h),
  w: Math.abs(mark.w),
  h: Math.abs(mark.h),
});

/**
 * Only the last crop counts; undo brings the one before back. With the
 * image's size, the crop is kept inside it: a crop dragged or moved past
 * the edge would otherwise add an empty margin to the upload.
 */
export const getCrop = (
  marks: Mark[],
  image?: { width: number; height: number },
) => {
  const crop = marks.filter((mark) => mark.tool === 'crop').pop();
  if (!crop || !crop.w || !crop.h) return undefined;
  const box = normalize(crop);
  if (!image) return box;
  const x = Math.max(0, box.x);
  const y = Math.max(0, box.y);
  const w = Math.min(image.width, box.x + box.w) - x;
  const h = Math.min(image.height, box.y + box.h) - y;
  return w > 0 && h > 0 ? { ...box, x, y, w, h } : undefined;
};

/**
 * Shift with an arrow key: a box grows or shrinks, never below 8 pixels.
 * An arrow's size is its direction, so it is not clamped.
 */
export const resizeMark = (mark: Mark, dx: number, dy: number): Mark =>
  mark.tool === 'arrow'
    ? { ...mark, w: mark.w + dx, h: mark.h + dy }
    : { ...mark, w: Math.max(8, mark.w + dx), h: Math.max(8, mark.h + dy) };

export const getStroke = (image: { width: number }) =>
  Math.max(3, Math.round(image.width / 400));

const drawArrow = (
  context: CanvasRenderingContext2D,
  mark: Mark,
  color: string,
  stroke: number,
) => {
  const angle = Math.atan2(mark.h, mark.w);
  const head = stroke * 5;
  const endX = mark.x + mark.w;
  const endY = mark.y + mark.h;
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = stroke;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(mark.x, mark.y);
  context.lineTo(endX, endY);
  context.stroke();
  context.beginPath();
  context.moveTo(endX, endY);
  context.lineTo(
    endX - head * Math.cos(angle - Math.PI / 7),
    endY - head * Math.sin(angle - Math.PI / 7),
  );
  context.lineTo(
    endX - head * Math.cos(angle + Math.PI / 7),
    endY - head * Math.sin(angle + Math.PI / 7),
  );
  context.closePath();
  context.fill();
};

const drawText = (
  context: CanvasRenderingContext2D,
  mark: Mark,
  colors: MarkColors,
  stroke: number,
) => {
  if (!mark.text) return;
  const size = stroke * 7;
  context.font = `600 ${size}px sans-serif`;
  context.textBaseline = 'top';
  const pad = size / 3;
  // Plain text, no box, as in macOS Markup.
  context.fillStyle = colors.text;
  context.fillText(mark.text, mark.x + pad, mark.y + pad);
};

/** The box a mark covers, for picking it with the pointer. */
export const getBounds = (
  context: CanvasRenderingContext2D,
  mark: Mark,
  stroke: number,
) => {
  if (mark.tool === 'text') {
    const size = stroke * 7;
    context.font = `600 ${size}px sans-serif`;
    const width = context.measureText(mark.text ?? '').width;
    return {
      x: mark.x,
      y: mark.y,
      w: width + (size / 3) * 2,
      h: (size * 5) / 3,
    };
  }
  return normalize(mark);
};

/** How far a point is from an arrow's shaft. */
export const distanceToArrow = (mark: Mark, x: number, y: number) => {
  const length = mark.w * mark.w + mark.h * mark.h;
  const t = length
    ? Math.max(
        0,
        Math.min(1, ((x - mark.x) * mark.w + (y - mark.y) * mark.h) / length),
      )
    : 0;
  return Math.hypot(x - (mark.x + t * mark.w), y - (mark.y + t * mark.h));
};

/** Dims everything outside the given boxes. */
const dimOutside = (
  context: CanvasRenderingContext2D,
  image: { width: number; height: number },
  boxes: Mark[],
  color: string,
) => {
  context.beginPath();
  context.rect(0, 0, image.width, image.height);
  boxes.forEach((box) => context.rect(box.x, box.y, box.w, box.h));
  context.fillStyle = color;
  context.fill('evenodd');
};

/**
 * The image with every mark on it. Highlights dim everything outside them;
 * a hidden area is a solid fill, not a blur, which can be partly undone.
 * The preview also dims what a crop will cut away; the flattened image cuts
 * it instead.
 */
export const drawMarks = (
  context: CanvasRenderingContext2D,
  image: CanvasImageSource & { width: number; height: number },
  marks: Mark[],
  colors: MarkColors,
  preview: boolean,
) => {
  const stroke = getStroke(image);
  const highlights = marks
    .filter((mark) => mark.tool === 'highlight')
    .map(normalize);

  context.clearRect(0, 0, image.width, image.height);
  context.drawImage(image, 0, 0);

  if (highlights.length) {
    // Dim everything, then put the highlighted parts back: an even-odd path
    // would dim again where two highlights overlap.
    context.fillStyle = colors.dim;
    context.fillRect(0, 0, image.width, image.height);
    highlights.forEach((box) =>
      context.drawImage(
        image,
        box.x,
        box.y,
        box.w,
        box.h,
        box.x,
        box.y,
        box.w,
        box.h,
      ),
    );
    context.strokeStyle = colors.highlight;
    context.lineWidth = stroke;
    highlights.forEach((box) => context.strokeRect(box.x, box.y, box.w, box.h));
  }

  marks.forEach((mark) => {
    if (mark.tool === 'hide') {
      const box = normalize(mark);
      context.fillStyle = colors.hide;
      context.fillRect(box.x, box.y, box.w, box.h);
    } else if (mark.tool === 'arrow') {
      drawArrow(context, mark, colors.arrow, stroke);
    } else if (mark.tool === 'text') {
      drawText(context, mark, colors, stroke);
    }
  });

  const crop = getCrop(marks, image);
  if (preview && crop) {
    dimOutside(context, image, [crop], colors.dim);
    context.setLineDash([stroke * 3, stroke * 2]);
    context.strokeStyle = colors.highlight;
    context.lineWidth = stroke / 2;
    context.strokeRect(crop.x, crop.y, crop.w, crop.h);
    context.setLineDash([]);
  }
};

/** The size of the uploaded image: cropped, then fitted into MAX_SIDE. */
export const getOutputSize = (width: number, height: number) => {
  const ratio = Math.min(1, MAX_SIDE / Math.max(width, height));
  // A canvas of zero pixels encodes to nothing.
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
};

/**
 * One image with every mark burnt in: only this leaves the browser, never
 * the original or the marks themselves. WebP where the browser can encode
 * it, PNG otherwise.
 */
export const flatten = async (
  image: CanvasImageSource & { width: number; height: number },
  marks: Mark[],
  colors: MarkColors,
): Promise<Blob> => {
  const full = document.createElement('canvas');
  full.width = image.width;
  full.height = image.height;
  drawMarks(full.getContext('2d'), image, marks, colors, false);

  const crop = getCrop(marks, image) ?? {
    tool: 'crop',
    x: 0,
    y: 0,
    w: image.width,
    h: image.height,
  };
  const size = getOutputSize(crop.w, crop.h);
  const output = document.createElement('canvas');
  output.width = size.width;
  output.height = size.height;
  output
    .getContext('2d')
    .drawImage(
      full,
      crop.x,
      crop.y,
      crop.w,
      crop.h,
      0,
      0,
      size.width,
      size.height,
    );

  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => output.toBlob(resolve, type, 0.9));
  const webp = await encode('image/webp');
  return webp?.type === 'image/webp' ? webp : encode('image/png');
};
