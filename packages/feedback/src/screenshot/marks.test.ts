import { describe, expect, it, vi } from 'vitest';

import {
  drawMarks,
  getCrop,
  getOutputSize,
  MAX_SIDE,
  normalize,
  resizeMark,
} from './marks';

describe('normalize', () => {
  it('turns a mark dragged up and to the left into a positive box', () => {
    expect(normalize({ tool: 'hide', x: 100, y: 80, w: -60, h: -30 })).toEqual({
      tool: 'hide',
      x: 40,
      y: 50,
      w: 60,
      h: 30,
    });
  });
});

describe('getOutputSize', () => {
  it('keeps an image that already fits', () => {
    expect(getOutputSize(1280, 720)).toEqual({ width: 1280, height: 720 });
  });

  it('fits the longest side into the upload limit', () => {
    expect(getOutputSize(3840, 2160)).toEqual({
      width: MAX_SIDE,
      height: 1080,
    });
    expect(getOutputSize(1000, 4000)).toEqual({
      width: 480,
      height: MAX_SIDE,
    });
  });

  it('never makes an empty image', () => {
    expect(getOutputSize(0.4, 3000)).toEqual({ width: 1, height: MAX_SIDE });
  });
});

describe('getCrop', () => {
  const crop = (x: number, y: number, w: number, h: number) => ({
    tool: 'crop' as const,
    x,
    y,
    w,
    h,
  });

  it('is undefined without a crop', () => {
    expect(getCrop([{ tool: 'hide', x: 0, y: 0, w: 5, h: 5 }])).toBeUndefined();
  });

  it('uses the last crop, so undo brings the previous one back', () => {
    expect(getCrop([crop(0, 0, 50, 50), crop(10, 10, 20, 20)])).toMatchObject({
      x: 10,
      y: 10,
      w: 20,
      h: 20,
    });
  });
});

describe('getCrop inside the image', () => {
  const image = { width: 800, height: 600 };

  it('keeps a crop dragged past the edge inside the image', () => {
    expect(
      getCrop([{ tool: 'crop', x: 700, y: 500, w: 300, h: -600 }], image),
    ).toMatchObject({ x: 700, y: 0, w: 100, h: 500 });
    expect(
      getCrop([{ tool: 'crop', x: -50, y: -20, w: 100, h: 70 }], image),
    ).toMatchObject({ x: 0, y: 0, w: 50, h: 50 });
  });

  it('drops a crop moved entirely off the image', () => {
    expect(
      getCrop([{ tool: 'crop', x: 900, y: 10, w: 50, h: 50 }], image),
    ).toBeUndefined();
  });
});

describe('resizeMark', () => {
  it('keeps a box at least 8 pixels', () => {
    expect(
      resizeMark({ tool: 'hide', x: 0, y: 0, w: 10, h: 10 }, -16, 0),
    ).toMatchObject({ w: 8, h: 10 });
  });

  it('keeps an arrow pointing where it was drawn', () => {
    expect(
      resizeMark({ tool: 'arrow', x: 100, y: 100, w: -50, h: -40 }, 16, 0),
    ).toMatchObject({ w: -34, h: -40 });
  });
});

describe('drawMarks', () => {
  it('does not dim where two highlights overlap', () => {
    const context = {
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      fill: vi.fn(),
      setLineDash: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    const image = { width: 800, height: 600 } as CanvasImageSource & {
      width: number;
      height: number;
    };
    drawMarks(
      context,
      image,
      [
        { tool: 'highlight', x: 0, y: 0, w: 100, h: 100 },
        { tool: 'highlight', x: 50, y: 50, w: 100, h: 100 },
      ],
      { highlight: 'h', arrow: 'a', text: 't', hide: 'x', dim: 'd' },
      true,
    );
    // The page is dimmed once, and each highlight is drawn back undimmed.
    expect(context.fillRect).toHaveBeenCalledTimes(1);
    expect(context.fill).not.toHaveBeenCalled();
    expect(context.drawImage).toHaveBeenLastCalledWith(
      image,
      50,
      50,
      100,
      100,
      50,
      50,
      100,
      100,
    );
  });
});
