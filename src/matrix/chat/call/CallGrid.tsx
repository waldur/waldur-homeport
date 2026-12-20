import {
  getTrackReferenceId,
  TrackReferenceOrPlaceholder,
} from '@livekit/components-core';
import { usePagination } from '@livekit/components-react';
import { FC } from 'react';

import { Pagination } from 'waldur-ui';

import { fitTiles, TILE_GAP } from './callLayout';
import { CallTileContext } from './callParticipants';
import { CallTile } from './CallTile';

const PAGER_HEIGHT = 40;

interface CallGridProps extends CallTileContext {
  tracks: TrackReferenceOrPlaceholder[];
  width: number;
  height: number;
}

/** Everyone at the same size, on as many pages as that takes. */
export const CallGrid: FC<CallGridProps> = ({
  tracks,
  width,
  height,
  ...tileContext
}) => {
  const count = tracks.length;
  const onOnePage = fitTiles(count, width, height);
  const tile =
    onOnePage.perPage < count
      ? fitTiles(count, width, height - PAGER_HEIGHT)
      : onOnePage;
  // LiveKit's paging moves whoever talks to the first page, without
  // reshuffling the tiles already on it.
  const pages = usePagination(tile.perPage, tracks);

  return (
    <div className="flex h-full flex-col items-center">
      <div
        className="flex min-h-0 grow flex-wrap content-center justify-center gap-1.5"
        style={{
          width: tile.columns * (tile.width + TILE_GAP) - TILE_GAP,
        }}
      >
        {pages.tracks.map((track) => (
          <CallTile
            key={getTrackReferenceId(track)}
            {...tileContext}
            trackRef={track}
            width={tile.width}
            height={tile.height}
            canPin={count > 1}
          />
        ))}
      </div>
      {pages.totalPageCount > 1 && (
        <Pagination
          currentPage={pages.currentPage}
          totalPages={pages.totalPageCount}
          onChange={pages.setPage}
        />
      )}
    </div>
  );
};
