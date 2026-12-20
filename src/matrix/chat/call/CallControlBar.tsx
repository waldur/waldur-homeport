import { DisconnectButton } from '@livekit/components-react';
import {
  ChatIcon,
  CornersInIcon,
  CornersOutIcon,
  DotsThreeIcon,
  PhoneSlashIcon,
  PictureInPictureIcon,
  XIcon,
} from '@phosphor-icons/react';
import { Track } from 'livekit-client';
import { FC, ReactNode, useContext, useEffect, useState } from 'react';

import { Badge, Tooltip } from 'waldur-ui';

import { translate } from '@/i18n';

import { AskToJoinMenu } from './AskToJoinMenu';
import { CallSettingsMenu } from './CallSettingsMenu';
import { CallTrackToggle } from './CallTrackToggle';
import { DockedChat, MatrixCallPortalContext } from './MatrixCallPortalContext';
import { AskToJoin } from './useAskToJoin';

const BarButton: FC<{
  label: string;
  onClick: () => void;
  icon: ReactNode;
}> = ({ label, onClick, icon }) => (
  <Tooltip label={label} side="top">
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="lk-button"
    >
      {icon}
    </button>
  </Tooltip>
);

interface CallControlBarProps {
  /** The mini view: no room for anything but the essentials. */
  compact: boolean;
  /** Too narrow for every button, so most are behind "More". */
  narrow: boolean;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  toggleFullscreen: () => void;
  ask: AskToJoin;
  askOpen: boolean;
  setAskOpen: (open: boolean) => void;
  /** The chat the call is docked with, if it is. */
  chat: DockedChat | null;
  /** Where menus open, if not in <body>; see CallSettingsMenu. */
  menuContainer: HTMLElement | null;
}

export const CallControlBar: FC<CallControlBarProps> = ({
  compact,
  narrow,
  isFullscreen,
  fullscreenSupported,
  toggleFullscreen,
  ask,
  askOpen,
  setAskOpen,
  chat,
  menuContainer,
}) => {
  const { requestTogglePopOut, isInDocumentPiP } = useContext(
    MatrixCallPortalContext,
  );
  // A permanent gap of the browser, so the button is hidden, not disabled.
  const pipSupported =
    typeof window !== 'undefined' && 'documentPictureInPicture' in window;

  const [moreOpen, setMoreOpen] = useState(false);
  const showMore = !compact && narrow && moreOpen;
  // The list of people to ask opens from the stage too, and is behind "More".
  useEffect(() => {
    if (askOpen && narrow) setMoreOpen(true);
  }, [askOpen, narrow]);
  const unread = chat && !chat.visible ? chat.unread : 0;

  return (
    <div className="lk-control-bar shrink-0">
      {!showMore && (
        <>
          <CallTrackToggle
            source={Track.Source.Microphone}
            label={translate('Toggle microphone')}
          />
          <CallTrackToggle
            source={Track.Source.Camera}
            label={translate('Toggle camera')}
          />
        </>
      )}
      {(compact || !narrow || showMore) && (
        <CallTrackToggle
          source={Track.Source.ScreenShare}
          label={translate('Share your screen')}
        />
      )}
      {!compact && (!narrow || showMore) && (
        <>
          <AskToJoinMenu
            ask={ask}
            open={askOpen}
            onOpenChange={setAskOpen}
            container={menuContainer}
          />
          <CallSettingsMenu container={menuContainer} />
          {fullscreenSupported && (
            <BarButton
              label={
                isFullscreen
                  ? translate('Exit fullscreen')
                  : translate('Enter fullscreen')
              }
              onClick={toggleFullscreen}
              icon={
                isFullscreen ? (
                  <CornersInIcon size={20} weight="bold" />
                ) : (
                  <CornersOutIcon size={20} weight="bold" />
                )
              }
            />
          )}
          {pipSupported && (
            <BarButton
              label={
                isInDocumentPiP
                  ? translate('Close Picture-in-Picture')
                  : translate('Open in Picture-in-Picture')
              }
              onClick={requestTogglePopOut}
              icon={<PictureInPictureIcon size={20} weight="bold" />}
            />
          )}
        </>
      )}
      {chat && !showMore && (
        <span className="relative inline-flex">
          <BarButton
            label={
              chat.visible
                ? translate('Hide chat')
                : unread > 0
                  ? translate('Show chat ({count} unread)', { count: unread })
                  : translate('Show chat')
            }
            onClick={chat.toggle}
            icon={
              <ChatIcon size={20} weight={chat.visible ? 'fill' : 'bold'} />
            }
          />
          {unread > 0 && (
            <Badge
              aria-hidden
              variant="primary"
              shape="pill"
              className="pointer-events-none absolute -top-2 -end-2"
            >
              {unread > 99 ? '99+' : unread}
            </Badge>
          )}
        </span>
      )}
      {!compact && narrow && (
        <BarButton
          label={showMore ? translate('Back') : translate('More')}
          onClick={() => {
            setMoreOpen(!moreOpen);
            // It goes with the buttons, without closing itself first.
            setAskOpen(false);
          }}
          icon={
            showMore ? (
              <XIcon size={20} weight="bold" />
            ) : (
              <DotsThreeIcon size={20} weight="bold" />
            )
          }
        />
      )}
      {!showMore && (
        <Tooltip label={translate('Leave call')} side="top">
          <DisconnectButton>
            <PhoneSlashIcon size={20} weight="bold" />
          </DisconnectButton>
        </Tooltip>
      )}
    </div>
  );
};
