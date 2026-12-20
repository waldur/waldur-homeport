import {
  getTrackReferenceId,
  TrackReferenceOrPlaceholder,
} from '@livekit/components-core';
import { useVisualStableUpdate } from '@livekit/components-react';
import classNames from 'classnames';
import { Track } from 'livekit-client';
import { FC, useState } from 'react';

import { CAMERA_RATIO, getFocusLayout, TILE_GAP } from './callLayout';
import { CallTileContext } from './callParticipants';
import { CallTile } from './CallTile';

interface CallFocusProps extends CallTileContext {
  main: TrackReferenceOrPlaceholder;
  others: TrackReferenceOrPlaceholder[];
  width: number;
  height: number;
}

/** A shared screen or a pinned person, with everyone else in a strip. */
export const CallFocus: FC<CallFocusProps> = ({
  main,
  others,
  width,
  height,
  ...tileContext
}) => {
  const [screenRatio, setScreenRatio] = useState(CAMERA_RATIO);
  const isScreen = main.source === Track.Source.ScreenShare;
  const layout = getFocusLayout(
    width,
    height,
    isScreen ? screenRatio : CAMERA_RATIO,
    others.length > 0,
  );
  const column = layout.side === 'column';
  const room = column ? layout.main.height : width;
  const size = column ? layout.tile.height : layout.tile.width;
  const visible = Math.max(
    1,
    Math.floor((room + TILE_GAP) / (size + TILE_GAP)),
  );
  const strip = useVisualStableUpdate(others, visible);

  return (
    <div
      className={classNames(
        'flex h-full items-center justify-center gap-1.5',
        !column && 'flex-col',
      )}
    >
      <CallTile
        {...tileContext}
        trackRef={main}
        {...layout.main}
        canPin
        onRatio={isScreen ? setScreenRatio : undefined}
      />
      {others.length > 0 && (
        <div
          className={classNames(
            'flex shrink-0 gap-1.5',
            column
              ? 'flex-col overflow-y-auto overflow-x-hidden'
              : 'max-w-full overflow-x-auto overflow-y-hidden',
          )}
          style={{
            maxHeight: column ? layout.main.height : undefined,
          }}
        >
          {strip.map((track) => (
            <CallTile
              key={getTrackReferenceId(track)}
              {...tileContext}
              {...layout.tile}
              trackRef={track}
              canPin
            />
          ))}
        </div>
      )}
    </div>
  );
};
