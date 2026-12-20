import { createContext } from 'react';

export interface PortalSlotEntry {
  roomId: string;
  el: HTMLDivElement;
}

export interface WidgetPosition {
  x: number;
  y: number;
}

/** The messages of the conversation the call is docked in. */
export interface DockedChat {
  visible: boolean;
  unread: number;
  toggle: () => void;
  /** Set when the call is above the messages, and as tall as its tiles. */
  stageMaxHeight?: number;
}

interface MatrixCallPortalContextValue {
  registeredSlot: PortalSlotEntry | null;
  registerSlot: (roomId: string, el: HTMLDivElement) => void;
  unregisterSlot: (roomId: string) => void;
  widgetPosition: WidgetPosition;
  setWidgetPosition: (pos: WidgetPosition) => void;
  /** Whether the host has the call mounted in a Document PiP window. */
  isInDocumentPiP: boolean;
  setIsInDocumentPiP: (v: boolean) => void;
  onReturnToCall: (cb: () => void) => () => void;
  requestReturnToCall: () => void;
  /** Asks the host to move the call into a Document PiP window, or back. */
  onTogglePopOut: (cb: () => void) => () => void;
  requestTogglePopOut: () => void;
  /**
   * Set by the conversation while it has the call docked: the button that
   * shows its messages sits in the call's own bar, in another React tree.
   */
  dockedChat: DockedChat | null;
  setDockedChat: (chat: DockedChat | null) => void;
}

const noop = () => {};

export const MatrixCallPortalContext =
  createContext<MatrixCallPortalContextValue>({
    registeredSlot: null,
    registerSlot: noop,
    unregisterSlot: noop,
    widgetPosition: { x: 24, y: 24 },
    setWidgetPosition: noop,
    isInDocumentPiP: false,
    setIsInDocumentPiP: noop,
    onReturnToCall: () => noop,
    requestReturnToCall: noop,
    onTogglePopOut: () => noop,
    requestTogglePopOut: noop,
    dockedChat: null,
    setDockedChat: noop,
  });
