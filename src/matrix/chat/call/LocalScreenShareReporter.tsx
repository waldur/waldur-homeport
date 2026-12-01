import { useLocalParticipant } from '@livekit/components-react';
import { useEffect } from 'react';

import {
  refreshLocalScreenShare,
  SCREEN_SHARE_HEARTBEAT_MS,
  setLocalScreenShare,
} from './localScreenShare';

/**
 * Copies my screen-share state out of LiveKit context into the
 * localScreenShare store. Rendered inside LiveKitRoom; leaving the call
 * unmounts it, which clears the flag even if the share was still on.
 */
export const LocalScreenShareReporter = () => {
  const { isScreenShareEnabled } = useLocalParticipant();
  useEffect(() => {
    setLocalScreenShare(isScreenShareEnabled);
    const heartbeat = isScreenShareEnabled
      ? window.setInterval(refreshLocalScreenShare, SCREEN_SHARE_HEARTBEAT_MS)
      : undefined;
    return () => {
      window.clearInterval(heartbeat);
      setLocalScreenShare(false);
    };
  }, [isScreenShareEnabled]);
  return null;
};
