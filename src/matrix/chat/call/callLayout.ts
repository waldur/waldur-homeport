/** Space between tiles (`gap-1.5`) and around them (`p-2`), in px. */
export const TILE_GAP = 6;
export const STAGE_PADDING = 8;

export const CAMERA_RATIO = 16 / 9;

/** Below this width, people on other pages beat ever smaller faces. */
const MIN_TILE_WIDTH = 120;

/** From here the chat fits beside the call. */
const BESIDE_MIN_WIDTH = 1000;
/**
 * Below it, on a phone, there is room for the call or the chat, not for both,
 * and not for every button of the call's bar.
 */
export const STACKED_MIN_WIDTH = 480;
/** Below it the small tiles below a large one get smaller. */
const NARROW_STAGE_WIDTH = 560;

/** What a chat below the call keeps at least: its message box and some lines. */
const CHAT_MIN_HEIGHT = 240;
const CHAT_MIN_SHARE = 0.36;
const CALL_BAR_HEIGHT = 64;
/** The call above a chat, `min-h-47`: its bar, a row of tiles and the pager. */
const CALL_MIN_HEIGHT = 188;

const SIDE_TILE_WIDTH = 124;
const ROW_TILE_WIDTH = 112;
const ROW_TILE_WIDTH_NARROW = 84;

interface Size {
  width: number;
  height: number;
}

interface TileLayout extends Size {
  columns: number;
  perPage: number;
}

export type ConversationLayout = 'beside' | 'stacked' | 'single';

/**
 * By the conversation's own width rather than where it is shown: a drawer can
 * be dragged wide, and the expanded one loses its room list's width.
 */
export const getConversationLayout = (
  width: number,
  height: number,
): ConversationLayout => {
  if (width >= BESIDE_MIN_WIDTH) return 'beside';
  const measured = width > 0 && height > 0;
  const fitsBoth =
    width >= STACKED_MIN_WIDTH && height >= CALL_MIN_HEIGHT + CHAT_MIN_HEIGHT;
  return measured && !fitsBoth ? 'single' : 'stacked';
};

/**
 * The most a call above the chat may take for its tiles. It takes only what
 * they fill, and the chat has the rest.
 */
export const getStageMaxHeight = (conversationHeight: number) => {
  const chat = Math.max(CHAT_MIN_HEIGHT, conversationHeight * CHAT_MIN_SHARE);
  return Math.floor(conversationHeight - chat - CALL_BAR_HEIGHT);
};

const fitInside = (width: number, height: number, ratio: number): Size => {
  const fitted = Math.max(0, Math.min(width, height * ratio));
  return { width: Math.floor(fitted), height: Math.floor(fitted / ratio) };
};

const largestTiles = (
  count: number,
  width: number,
  height: number,
): TileLayout => {
  let best: TileLayout = { width: 0, height: 0, columns: 1, perPage: count };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const tile = fitInside(
      (width - TILE_GAP * (columns - 1)) / columns,
      (height - TILE_GAP * (rows - 1)) / rows,
      CAMERA_RATIO,
    );
    if (tile.width > best.width) best = { ...tile, columns, perPage: count };
  }
  return best;
};

/**
 * The columns that give `count` people the largest 16:9 tiles in the area.
 * LiveKit's own grid goes by head count, which in a wide, short area means
 * rows of thin strips. Where tiles would be narrower than the minimum, fewer
 * people share a page.
 */
export const fitTiles = (
  count: number,
  width: number,
  height: number,
): TileLayout => {
  let layout = largestTiles(count, width, height);
  while (layout.perPage > 1 && layout.width < MIN_TILE_WIDTH) {
    layout = largestTiles(layout.perPage - 1, width, height);
  }
  return layout;
};

const cameraTile = (width: number): Size => ({
  width,
  height: Math.round(width / CAMERA_RATIO),
});

/**
 * One large tile of the given shape and, if there are others, a strip of small
 * ones beside it or below it, whichever leaves the large one more room.
 */
export const getFocusLayout = (
  width: number,
  height: number,
  ratio: number,
  hasOthers: boolean,
): { main: Size; side: 'column' | 'row'; tile: Size } => {
  const column = cameraTile(SIDE_TILE_WIDTH);
  const row = cameraTile(
    width < NARROW_STAGE_WIDTH ? ROW_TILE_WIDTH_NARROW : ROW_TILE_WIDTH,
  );
  if (!hasOthers) {
    return { main: fitInside(width, height, ratio), side: 'row', tile: row };
  }
  const beside = fitInside(width - column.width - TILE_GAP, height, ratio);
  const above = fitInside(width, height - row.height - TILE_GAP, ratio);
  return beside.width > above.width
    ? { main: beside, side: 'column', tile: column }
    : { main: above, side: 'row', tile: row };
};
