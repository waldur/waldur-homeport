import { getCssVar } from 'waldur-design-tokens';

/**
 * Everything blacked out before a page capture is rendered: elements marked
 * `data-feedback-mask` by the shared secret components (SecretInput,
 * SecretValueField, masked property values, SSH keys) and every password
 * field.
 */
const MASK_SELECTOR = '[data-feedback-mask], input[type="password"]';

const MASK_ID = 'data-feedback-mask-id';

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Empty capture'))),
      'image/png',
    ),
  );

/**
 * The visible viewport, drawn from the DOM. A masked element is hidden in the
 * copy that gets rendered, so its value never reaches the image, and a solid
 * box is painted over the place it held. Hidden, not emptied: an emptied
 * element shrinks, the page around it shifts, and the box no longer covers it.
 */
/** The capture library, loaded once; start it early to save the wait. */
export const loadCaptureLibrary = () => import('modern-screenshot');

/**
 * The properties copied onto the copy of each element: the standard ones.
 * Every element also inherits several hundred design-token custom
 * properties, which the computed values already resolve; copying them
 * tripled the capture time without changing a pixel.
 */
const getStyleProperties = () => {
  const style = getComputedStyle(document.documentElement);
  return Array.from(style).filter((name) => !name.startsWith('--'));
};

export const captureViewport = async (): Promise<Blob> => {
  const { domToCanvas } = await loadCaptureLibrary();
  const targets = Array.from(document.querySelectorAll(MASK_SELECTOR));
  targets.forEach((element, index) =>
    element.setAttribute(MASK_ID, String(index)),
  );
  const boxes = targets.map((element) => ({
    rect: element.getBoundingClientRect(),
    radius: parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0,
  }));
  const scale = window.devicePixelRatio || 1;
  try {
    const canvas = await domToCanvas(document.body, {
      width: window.innerWidth,
      height: window.innerHeight,
      scale,
      includeStyleProperties: getStyleProperties(),
      // The copy is drawn with the browser's default 8px body margin, which
      // shifts the page off the boxes painted over masked elements.
      style: { margin: '0' },
      // A <noscript> fallback would be drawn as text over the page.
      filter: (node) => node.nodeName !== 'NOSCRIPT',
      onCloneEachNode: (cloned) => {
        if (!(cloned instanceof HTMLElement) || !cloned.hasAttribute(MASK_ID)) {
          return;
        }
        if (cloned instanceof HTMLInputElement) {
          cloned.value = '';
          cloned.setAttribute('value', '');
          cloned.placeholder = '';
        } else {
          // Styles are already copied onto every node of the copy, so a
          // child's own `visibility` would beat one inherited from here.
          [cloned, ...Array.from(cloned.querySelectorAll<HTMLElement>('*'))]
            .filter((node) => node.style)
            .forEach((node) => (node.style.visibility = 'hidden'));
        }
      },
    });
    const context = canvas.getContext('2d');
    // Dark in either theme, like a hidden area in the editor.
    context.fillStyle = getCssVar('--color-gray-900');
    for (const { rect, radius } of boxes) {
      if (rect.width && rect.height) {
        // With the element's own corners, so a masked input keeps its shape.
        context.beginPath();
        context.roundRect(
          rect.x * scale,
          rect.y * scale,
          rect.width * scale,
          rect.height * scale,
          radius * scale,
        );
        context.fill();
      }
    }
    return toBlob(canvas);
  } finally {
    targets.forEach((element) => element.removeAttribute(MASK_ID));
  }
};
