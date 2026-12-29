import {
  ChatsCircleIcon,
  CloudArrowUpIcon,
  PhoneIcon,
} from '@phosphor-icons/react';
import classNames from 'classnames';
import {
  FC,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import Dropzone from 'react-dropzone';

import { BaseButton } from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { translate } from '@/i18n';
import { isChatNotificationsEnabled } from '@/matrix/utils';
import { NoResult } from '@/navigation/header/search/NoResult';
import { useUser } from '@/workspace/hooks';

import { CallInProgressBanner } from './call/CallInProgressBanner';
import { getConversationLayout, getStageMaxHeight } from './call/callLayout';
import { MatrixCallDockSlot } from './call/MatrixCallDockSlot';
import { MatrixCallPortalContext } from './call/MatrixCallPortalContext';
import { useElementSize } from './call/useElementSize';
import { useMatrixCall } from './call/useMatrixCall';
import { MatrixChatHeader } from './MatrixChatHeader';
import { MatrixDesktopNotificationsNotice } from './MatrixDesktopNotificationsNotice';
import {
  MatrixMessageActionsProvider,
  useMatrixMessageActionsValue,
} from './MatrixMessageActionsContext';
import { MatrixMessageInput } from './MatrixMessageInput';
import { MatrixMessageList } from './MatrixMessageList';
import { MatrixSyncStatus } from './MatrixSyncStatus';
import { MatrixTypingIndicator } from './MatrixTypingIndicator';
import { buildReplyFields } from './messageContent';
import { isRoomOpenElsewhere } from './roomViews';
import { useAllMatrixRooms } from './useAllMatrixRooms';
import { useMatrixClient } from './useMatrixClient';
import { useMatrixFileUpload } from './useMatrixFileUpload';
import { useMatrixRoom } from './useMatrixRoom';
import { useRoomMemberImages, useRoomMemberNames } from './useRoomMemberNames';
import { buildVoiceContent } from './voice/buildVoiceContent';
import { generateWaveform } from './voice/generateWaveform';
import { useVoiceRecorder } from './voice/useVoiceRecorder';

interface MatrixChatDrawerProps {
  roomUuid: string;
  projectUuid?: string;
  /** The step discussion the room is for, when it is one. */
  discussionUuid?: string;
  roomAlias?: string | null;
  /** Room name resolved by the caller — avoids a redundant rooms lookup. */
  roomName?: string;
  onBack?: () => void;
}

export const MatrixChatDrawer: FC<MatrixChatDrawerProps> = ({
  roomUuid,
  projectUuid,
  discussionUuid,
  roomAlias,
  roomName,
  onBack,
}) => {
  const {
    connect,
    connectionState,
    userId,
    error,
    activeRoomId,
    activeRoomUuid,
    requestedRoomUuid,
    failedRoomUuid,
    registerRoomView,
    showRoomHere,
  } = useMatrixClient();
  // The timeline, typing, calls and uploads follow the active room, so until
  // this room is the active one they belong to another room than the header.
  const roomNotOpen = activeRoomUuid !== roomUuid;
  // Nothing is coming for this room: a spinner would wait forever.
  const roomOpenElsewhere = isRoomOpenElsewhere(
    { connectionState, activeRoomUuid, requestedRoomUuid },
    roomUuid,
  );
  const { callState, callRoomId, callRoomUuid } = useMatrixCall();
  const {
    requestReturnToCall,
    isInDocumentPiP,
    registeredSlot,
    setDockedChat,
  } = useContext(MatrixCallPortalContext);
  const { rooms: allRooms } = useAllMatrixRooms();
  const memberNames = useRoomMemberNames(roomUuid);
  const memberImages = useRoomMemberImages(roomUuid);
  const currentUser = useUser();
  const {
    uploadFile,
    uploading,
    pendingFiles,
    addFiles,
    removePending,
    unstage,
  } = useMatrixFileUpload();
  const recorder = useVoiceRecorder();
  const [sendingVoice, setSendingVoice] = useState(false);

  const startRecording = useCallback(() => {
    // getUserMedia rejects if the user denies the mic prompt; fall back to the
    // normal composer rather than leaving a stuck recording UI.
    recorder.start().catch(() => {});
  }, [recorder]);

  // The room member list may omit the current user; their Waldur full name is
  // authoritative, so add it so own messages never fall back to the (emoji-
  // laden) Matrix display name.
  const resolvedMemberNames = useMemo(() => {
    if (!userId || !currentUser?.full_name || memberNames.has(userId)) {
      return memberNames;
    }
    return new Map(memberNames).set(userId, currentUser.full_name);
  }, [memberNames, userId, currentUser?.full_name]);

  const {
    messages,
    typingUsers,
    markRoomRead,
    loading,
    loadingOlder,
    hasOlderMessages,
    loadOlderMessages,
    restoring,
  } = useMatrixRoom();
  const messageActions = useMatrixMessageActionsValue(messages);

  const sendVoiceMessage = useCallback(async () => {
    if (roomNotOpen) return;
    // A reply being written goes with the voice message.
    const { replyTo, cancelReply } = messageActions;
    setSendingVoice(true);
    try {
      const result = await recorder.stop();
      if (!result) return;
      const { blob, durationMs } = result;
      const { waveform } = await generateWaveform(blob);
      const sent = await uploadFile(
        new File([blob], 'voice-message', { type: blob.type }),
        (media) =>
          buildVoiceContent({
            media,
            mimetype: blob.type,
            size: blob.size,
            durationMs,
            waveform,
          }),
        replyTo
          ? buildReplyFields(replyTo.eventId, replyTo.sender, userId)
          : undefined,
      );
      if (sent && replyTo) cancelReply(replyTo.eventId);
    } finally {
      setSendingVoice(false);
    }
  }, [roomNotOpen, recorder, uploadFile, messageActions, userId]);

  // Before paint: beside another view's room, a view that asked any later
  // would first show the notice for the room it is about to open.
  useLayoutEffect(() => {
    connect(roomUuid);
  }, [roomUuid]);

  useEffect(() => registerRoomView(roomUuid), [registerRoomView, roomUuid]);

  // 'discovering' is included so the drawer reserves the call pane the moment
  // a room is claimed — otherwise MatrixCallHost falls back to the floating
  // widget for the entire token-acquisition window and flashes when it docks.
  const callLive =
    callState === 'discovering' ||
    callState === 'connecting' ||
    callState === 'connected';
  // A failed call stays anchored to its room so the error panel docks here
  // rather than detaching into the floating widget. The cross-room banner stays
  // tied to live calls only — a failed call elsewhere is nothing to return to.
  const callAnchored = callLive || callState === 'error';
  const showCallView =
    callAnchored && callRoomId === activeRoomId && !roomNotOpen;
  const showCrossRoomBanner =
    callLive && callRoomId !== null && callRoomId !== activeRoomId;
  const callRoom = callRoomUuid
    ? allRooms.find((r) => r.uuid === callRoomUuid)
    : null;

  const [bodyEl, setBodyEl] = useState<HTMLDivElement | null>(null);
  const { width, height } = useElementSize(bodyEl);
  // The button that shows the chat sits in the call's bar. Where that is not
  // here, the chat stays up: the call failed, is in a Picture-in-Picture
  // window, or in another view of this room (the drawer over the project's
  // Communication tab).
  const holdsCall = Boolean(bodyEl?.contains(registeredSlot?.el ?? null));
  const hasCallBar = callLive && !isInDocumentPiP && holdsCall;
  const ownLayout = getConversationLayout(width, height);
  const layout = !hasCallBar && ownLayout === 'single' ? 'stacked' : ownLayout;
  // Null until the user chooses: with room for one, a call opens on the call.
  const [chatChoice, setChatChoice] = useState<boolean | null>(null);
  useEffect(() => {
    if (!callLive) setChatChoice(null);
  }, [callLive]);
  const chatOpen = !hasCallBar || (chatChoice ?? layout !== 'single');
  const showChat = !showCallView || chatOpen;
  const chatBelowCall = showCallView && layout === 'stacked';

  const room = allRooms.find((r) => r.uuid === roomUuid);
  // As in the room list, a muted room's unread waits unannounced.
  const unread =
    room && room.notificationLevel !== 'mute' ? room.unreadCount : 0;
  const callDocked = showCallView && hasCallBar;
  const stageMaxHeight =
    chatBelowCall && chatOpen && height > 0
      ? getStageMaxHeight(height)
      : undefined;
  useEffect(() => {
    if (!callDocked) return;
    setDockedChat({
      visible: chatOpen,
      unread,
      toggle: () => setChatChoice(!chatOpen),
      stageMaxHeight,
    });
    return () => setDockedChat(null);
  }, [callDocked, chatOpen, unread, stageMaxHeight, setDockedChat]);

  const callPaneClass =
    !showChat || layout === 'beside'
      ? 'grow'
      : layout === 'single'
        ? // Only the call's bar (CALL_BAR_HEIGHT and less than the stage's
          // padding), so that the call stays here rather than float over the
          // messages being read.
          'h-17 shrink-0'
        : hasCallBar
          ? // As tall as the call's tiles; the minimum, CALL_MIN_HEIGHT, is
            // for a call that is connecting and has none yet.
            'min-h-47 shrink-0'
          : // A failed call's message, or where a popped out one went: gives
            // way to the message box.
            'h-45';
  const chatPaneClass =
    showCallView && layout === 'beside'
      ? 'w-90 shrink-0 border-s border-secondary'
      : chatBelowCall && !hasCallBar
        ? 'min-h-38 grow shrink-0 basis-0'
        : 'min-h-0 grow';

  // An ended session has no client left, so its panel replaces the
  // conversation whatever the drawer showed before.
  const sessionEnded = connectionState === 'ended';
  const showConnectionError =
    sessionEnded ||
    (connectionState === 'error' && messages.length === 0 && !showCallView) ||
    (connectionState === 'connected' &&
      failedRoomUuid === roomUuid &&
      roomNotOpen);

  return (
    <MatrixMessageActionsProvider value={messageActions}>
      <Dropzone
        noClick
        noKeyboard
        disabled={connectionState !== 'connected' || roomNotOpen}
        onDrop={(files) => addFiles(files)}
      >
        {({ getRootProps, getInputProps, isDragActive }) => (
          <div
            {...getRootProps({
              className: 'team-chat h-full flex flex-col relative',
            })}
            // The waldur-integration-testing suite selects the open
            // conversation by this (docs/e2e-locators.md).
            data-testid="team-chat-conversation"
          >
            <input {...getInputProps()} />
            {isDragActive && (
              <div className="tc-dropzone-overlay">
                <div className="tc-dropzone-card">
                  <CloudArrowUpIcon size={36} weight="bold" />
                  <span>{translate('Drop files to attach')}</span>
                </div>
              </div>
            )}
            <MatrixChatHeader
              roomUuid={roomUuid}
              roomName={roomName || room?.room_name || translate('Chat')}
              roomAlias={roomAlias}
              projectUuid={projectUuid}
              discussionUuid={discussionUuid}
              onBack={onBack}
            />

            {messages.length > 0 && !restoring && (
              <MatrixSyncStatus state={connectionState} error={error} />
            )}

            {!roomNotOpen && <CallInProgressBanner />}

            {showCrossRoomBanner && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-success-subtle border-b border-b-secondary">
                <PhoneIcon size={16} className="text-success" weight="fill" />
                <span className="text-sm grow">
                  {translate('Call in progress in {room}', {
                    room:
                      (callRoom as any)?.room_name ?? translate('another room'),
                  })}
                </span>
                <BaseButton
                  variant="tertiary"
                  size="sm"
                  onClick={requestReturnToCall}
                  label={translate('Return to call')}
                />
              </div>
            )}

            <div
              ref={setBodyEl}
              data-testid="conversation-body"
              data-layout={showCallView ? layout : undefined}
              className={classNames(
                'min-h-0 grow overflow-hidden flex',
                !(showCallView && layout === 'beside') && 'flex-col',
              )}
            >
              {showConnectionError && (
                <div className="grow flex items-center justify-center p-3">
                  <LoadingErred
                    loadData={() => connect(roomUuid)}
                    message={
                      sessionEnded
                        ? translate('Your chat session has ended.')
                        : error ||
                          translate('Could not connect to the chat server.')
                    }
                  />
                </div>
              )}
              {showCallView && (
                <div
                  className={classNames(
                    'relative min-w-0 overflow-hidden flex',
                    callPaneClass,
                  )}
                >
                  <MatrixCallDockSlot roomId={activeRoomId} />
                </div>
              )}
              {showChat && !showConnectionError && (
                <div className={classNames('flex flex-col', chatPaneClass)}>
                  <div className="min-h-0 grow overflow-hidden flex flex-col">
                    {roomOpenElsewhere ? (
                      <NoResult
                        icon={<ChatsCircleIcon weight="bold" size={24} />}
                        title={translate('Another conversation is open')}
                        message={translate(
                          'Only one conversation can be open at a time.',
                        )}
                        buttonTitle={translate('Open here')}
                        callback={() => showRoomHere(roomUuid)}
                      />
                    ) : (
                      <MatrixMessageList
                        messages={messages}
                        userId={userId}
                        memberNames={resolvedMemberNames}
                        memberImages={memberImages}
                        loading={
                          !restoring &&
                          (loading ||
                            connectionState === 'connecting' ||
                            roomNotOpen)
                        }
                        loadingOlder={loadingOlder}
                        hasOlderMessages={hasOlderMessages}
                        onLoadOlder={loadOlderMessages}
                        onReadLatest={markRoomRead}
                      />
                    )}
                  </div>
                  {!roomNotOpen && (
                    <MatrixTypingIndicator
                      typingUsers={typingUsers}
                      memberImages={memberImages}
                    />
                  )}
                  <div className="tc-composer-dock">
                    {/* Beside the composer: the offer follows a message sent. A chat
                        below a call has no room for it, so it waits. */}
                    {isChatNotificationsEnabled() && !chatBelowCall && (
                      <MatrixDesktopNotificationsNotice />
                    )}
                    <MatrixMessageInput
                      roomUuid={roomUuid}
                      uploadFile={uploadFile}
                      uploading={uploading}
                      pendingFiles={pendingFiles}
                      addFiles={addFiles}
                      removePending={removePending}
                      unstage={unstage}
                      onStartRecording={startRecording}
                      recordingSupported={recorder.supported}
                      recording={recorder.state === 'recording' || sendingVoice}
                      recordingElapsedMs={recorder.elapsedMs}
                      sendingVoice={sendingVoice}
                      onCancelRecording={recorder.cancel}
                      onSendVoice={sendVoiceMessage}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </Dropzone>
    </MatrixMessageActionsProvider>
  );
};
