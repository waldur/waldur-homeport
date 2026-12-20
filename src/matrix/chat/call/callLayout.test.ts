import { describe, expect, it } from 'vitest';

import {
  fitTiles,
  getConversationLayout,
  getFocusLayout,
  getStageMaxHeight,
  TILE_GAP,
} from './callLayout';

const ratio = (t: { width: number; height: number }) => t.width / t.height;

describe('fitTiles', () => {
  it('keeps 16:9 and stays inside the area', () => {
    for (const count of [1, 2, 3, 5, 6, 9, 12, 25]) {
      const t = fitTiles(count, 700, 318);
      expect(ratio(t)).toBeCloseTo(16 / 9, 1);
      const rows = Math.ceil(t.perPage / t.columns);
      expect(t.columns * t.width + (t.columns - 1) * TILE_GAP).toBeLessThan(
        701,
      );
      expect(rows * t.height + (rows - 1) * TILE_GAP).toBeLessThan(319);
    }
  });

  it('puts three people in one row of a wide, short area', () => {
    expect(fitTiles(3, 1058, 170).columns).toBe(3);
  });

  it('stacks two people in a tall, narrow area', () => {
    const t = fitTiles(2, 344, 338);
    expect(t.columns).toBe(1);
    expect(t.width).toBe(295);
  });

  it('moves people to another page rather than going below the minimum', () => {
    const t = fitTiles(25, 700, 318);
    expect(t.perPage).toBe(20);
    expect(t.width).toBeGreaterThanOrEqual(120);
    expect(fitTiles(6, 700, 318).perPage).toBe(6);
  });

  it('still shows one person where not even one minimum tile fits', () => {
    const t = fitTiles(4, 150, 60);
    expect(t.perPage).toBe(1);
    expect(t.height).toBeLessThanOrEqual(60);
  });

  it('has no size before the area is measured', () => {
    expect(fitTiles(4, 0, 0)).toMatchObject({ width: 0, height: 0 });
  });
});

describe('getConversationLayout', () => {
  it.each([
    [1260, 'beside'],
    [1000, 'beside'],
    [999, 'stacked'],
    [780, 'stacked'],
    // The narrowest drawer (560), less its borders.
    [540, 'stacked'],
    [480, 'stacked'],
    [479, 'single'],
    [358, 'single'],
    // Not measured yet.
    [0, 'stacked'],
  ])('lays a %i px conversation out as %s', (width, layout) => {
    expect(getConversationLayout(width, width && 600)).toBe(layout);
  });
});

describe('a conversation with little height', () => {
  it('shows the call or the chat where both do not fit', () => {
    expect(getConversationLayout(780, 427)).toBe('single');
    expect(getConversationLayout(780, 428)).toBe('stacked');
    expect(getConversationLayout(1100, 240)).toBe('beside');
  });

  it('keeps room for the chat below the call', () => {
    expect(getStageMaxHeight(1000)).toBe(576);
    expect(getStageMaxHeight(428)).toBe(124);
  });
});

describe('getFocusLayout', () => {
  it('puts people beside a screen in a wide area', () => {
    const l = getFocusLayout(700, 318, 16 / 9, true);
    expect(l.side).toBe('column');
    expect(l.main.height).toBe(318);
  });

  it('puts them below it in a narrow or tall one', () => {
    expect(getFocusLayout(344, 338, 16 / 9, true).side).toBe('row');
    expect(getFocusLayout(700, 690, 16 / 9, true).side).toBe('row');
  });

  it.each([
    [698, 441, 'row', 661],
    [698, 318, 'column', 565],
    [524, 180, 'column', 320],
  ])('makes a screen as large as fits in %i × %i', (w, h, side, width) => {
    const l = getFocusLayout(w, h, 16 / 9, true);
    expect(l.side).toBe(side);
    expect(l.main.width).toBeGreaterThanOrEqual(width - 1);
  });

  it('gives a lone tile the whole area, uncropped', () => {
    const l = getFocusLayout(1058, 318, 16 / 9, false);
    expect(l.main).toEqual({ width: 565, height: 318 });
  });

  it("follows the shared window's own shape", () => {
    const l = getFocusLayout(700, 318, 4 / 3, true);
    expect(l.main).toEqual({ width: 424, height: 318 });
  });
});
