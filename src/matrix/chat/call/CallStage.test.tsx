import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Track } from 'livekit-client';
import { createRef, FC, PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  tracks: [] as any[],
  size: { width: 714, height: 332 },
  quality: 'excellent',
  dockedChat: null as any,
  pip: false,
  setPage: vi.fn(),
}));

vi.mock('@livekit/components-react', async () => {
  const { createElement } = await import('react');
  return {
    useTracks: () => h.tracks,
    useSpeakingParticipants: () => [],
    useRemoteParticipants: () =>
      h.tracks.map((t) => t.participant).filter((p) => !p.isLocal),
    useLocalParticipant: () => ({ localParticipant: { identity: 'me' } }),
    useConnectionQualityIndicator: () => ({ quality: h.quality }),
    useVisualStableUpdate: (tracks: any[]) => tracks,
    usePagination: (perPage: number, tracks: any[]) => ({
      tracks: tracks.slice(0, perPage),
      totalPageCount: Math.ceil(tracks.length / perPage),
      currentPage: 1,
      setPage: h.setPage,
    }),
    ParticipantTile: ({ trackRef, children, style }: any) =>
      createElement(
        'div',
        {
          'data-testid': `tile-${trackRef.participant.identity}-${trackRef.source}`,
          style,
        },
        children,
      ),
    VideoTrack: () => null,
    TrackMutedIndicator: () => null,
    DisconnectButton: ({ children }: PropsWithChildren) =>
      createElement('button', { 'data-testid': 'leave' }, children),
  };
});
vi.mock('./CallTrackToggle', () => ({
  CallTrackToggle: ({ label }: { label: string }) => <button>{label}</button>,
}));
vi.mock('./AskToJoinMenu', () => ({
  AskToJoinMenu: ({ open }: { open: boolean }) => (
    <button>{open ? 'Ask list' : 'Ask to join'}</button>
  ),
}));
vi.mock('./CallSettingsMenu', () => ({
  CallSettingsMenu: () => <button>Settings</button>,
}));
vi.mock('./useElementSize', () => ({ useElementSize: () => h.size }));

import { CallStage } from './CallStage';
import { MatrixCallPortalContext } from './MatrixCallPortalContext';

const { Camera, ScreenShare } = Track.Source;
const track = (identity: string, source = Camera, on = true): any => ({
  participant: { identity, isLocal: identity === 'me' },
  source,
  ...(on && { publication: { source, isMuted: false, track: {} } }),
});
const people = new Map(
  ['me', 'bob', 'kenji'].map((id) => [
    id,
    { userId: `@${id}:s`, displayName: `${id} Lab` },
  ]),
);

const Stage: FC<{ compact?: boolean }> = ({ compact = false }) => (
  <MatrixCallPortalContext.Provider
    value={
      {
        requestTogglePopOut: vi.fn(),
        isInDocumentPiP: h.pip,
        dockedChat: h.dockedChat,
      } as any
    }
  >
    <CallStage
      compact={compact}
      encrypted
      containerRef={createRef()}
      fullscreenTarget={document.body}
      askToJoin={{} as any}
      people={people}
      images={new Map()}
    />
  </MatrixCallPortalContext.Provider>
);
const tile = (identity: string, source = Camera) =>
  screen.queryByTestId(`tile-${identity}-${source}`)!;
const widthOf = (el: HTMLElement) => parseInt(el.style.width);

beforeEach(() => {
  h.size = { width: 714, height: 332 };
  h.quality = 'excellent';
  h.dockedChat = null;
  h.pip = false;
  h.tracks = [track('me'), track('bob'), track('kenji', Camera, false)];
});

describe('CallStage tiles', () => {
  it('names people, and shows initials for a camera that is off', () => {
    render(<Stage />);
    expect(within(tile('me')).getByText('You')).toBeInTheDocument();
    expect(within(tile('bob')).getByText('bob Lab')).toBeInTheDocument();
    expect(within(tile('bob')).queryByText('BL')).toBeNull();
    expect(within(tile('kenji')).getByText('KL')).toBeInTheDocument();
  });

  it('mentions the connection only when it is poor', () => {
    const { rerender } = render(<Stage />);
    expect(screen.queryByLabelText('Poor connection')).toBeNull();
    h.quality = 'poor';
    rerender(<Stage />);
    expect(screen.getAllByLabelText('Poor connection')).toHaveLength(3);
  });

  it('shows six people above the chat of a drawer in a short window', () => {
    h.size = { width: 780, height: 180 };
    h.tracks = Array.from({ length: 6 }, (_, i) => track(`p${i}`));
    render(<Stage />);
    expect(screen.getAllByTestId(/^tile-/)).toHaveLength(6);
  });

  it('splits a crowd into pages', async () => {
    h.tracks = Array.from({ length: 30 }, (_, i) => track(`p${i}`));
    render(<Stage />);
    expect(screen.getAllByTestId(/^tile-/)).toHaveLength(15);
    expect(screen.getByRole('navigation')).toHaveTextContent('12');
    await userEvent.click(screen.getByRole('button', { name: '2' }));
    expect(h.setPage).toHaveBeenCalledWith(2);
  });

  it('sizes tiles for the room there is, not for the height they take', () => {
    h.size = { width: 560, height: 40 };
    h.dockedChat = { visible: true, unread: 0, stageMaxHeight: 500 };
    render(<Stage />);
    expect(widthOf(tile('bob'))).toBeGreaterThan(250);
  });

  it('gives a shared screen the room, with people beside it', () => {
    h.tracks.push(track('bob', ScreenShare));
    render(<Stage />);
    expect(widthOf(tile('bob', ScreenShare))).toBeGreaterThan(500);
    expect(widthOf(tile('bob'))).toBe(124);
  });
});

describe('CallStage in the mini view', () => {
  it('shows you while you are alone', () => {
    h.tracks = [track('me')];
    render(<Stage compact />);
    expect(screen.getAllByTestId(/^tile-/)).toEqual([tile('me')]);
  });

  it('shows someone else, and you in the corner', () => {
    h.size = { width: 318, height: 179 };
    render(<Stage compact />);
    expect(screen.getAllByTestId(/^tile-/)).toEqual([tile('bob'), tile('me')]);
    expect(widthOf(tile('bob'))).toBe(318);
    expect(widthOf(tile('me'))).toBeLessThan(100);
  });
});

it('carries the lock only away from the room name', () => {
  const { rerender } = render(<Stage />);
  expect(screen.queryByLabelText('End-to-end encrypted')).toBeNull();
  h.pip = true;
  rerender(<Stage />);
  expect(screen.getByLabelText('End-to-end encrypted')).toBeInTheDocument();
});

describe('CallStage pin', () => {
  it('says whom each button pins', () => {
    render(<Stage />);
    expect(
      screen.getByRole('button', { name: 'Pin for me: bob Lab' }),
    ).toBeInTheDocument();
  });

  const press = (name: string, el: HTMLElement) =>
    userEvent.click(
      within(el).getByRole('button', { name: new RegExp(`^${name}`) }),
    );

  it('pins a person over a shared screen, and unpins them', async () => {
    h.tracks.push(track('kenji', ScreenShare));
    render(<Stage />);
    await press('Pin for me', tile('bob'));
    expect(widthOf(tile('bob'))).toBeGreaterThan(500);
    expect(widthOf(tile('kenji', ScreenShare))).toBe(124);
    await press('Unpin', tile('bob'));
    expect(widthOf(tile('bob'))).toBe(124);
  });

  it('carries over to the mini view', async () => {
    const { rerender } = render(<Stage />);
    await press('Pin for me', tile('kenji'));
    rerender(<Stage compact />);
    expect(tile('kenji')).toBeInTheDocument();
    expect(tile('bob')).toBeNull();
  });

  it('ends when that person leaves, and does not return with them', async () => {
    const { rerender } = render(<Stage />);
    await press('Pin for me', tile('bob'));
    const all = h.tracks;
    h.tracks = all.filter((t) => t.participant.identity !== 'bob');
    rerender(<Stage />);
    h.tracks = all;
    rerender(<Stage />);
    expect(
      within(tile('bob')).getByRole('button', { name: /^Pin for me/ }),
    ).toBeInTheDocument();
  });

  it('is not offered to someone alone', () => {
    h.tracks = [track('me')];
    render(<Stage />);
    expect(screen.queryByRole('button', { name: /^Pin for me/ })).toBeNull();
  });
});

describe('CallStage bar', () => {
  it('keeps most buttons behind More where they do not fit', async () => {
    h.size = { width: 358, height: 352 };
    render(<Stage />);
    expect(screen.queryByText('Settings')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(await screen.findByText('Settings')).toBeInTheDocument();
  });

  it('opens the list of people to ask from the stage where it is behind More', async () => {
    h.size = { width: 358, height: 352 };
    h.tracks = [track('me')];
    render(<Stage />);
    await userEvent.click(screen.getByText('Ask someone to join'));
    expect(screen.getByText('Ask list')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Toggle microphone')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Ask someone to join'));
    expect(screen.getByText('Ask list')).toBeInTheDocument();
  });

  it('can still mute and leave in the mini view after More was left open', async () => {
    h.size = { width: 358, height: 352 };
    const { rerender } = render(<Stage />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    h.size = { width: 318, height: 179 };
    rerender(<Stage compact />);
    expect(screen.getByText('Toggle microphone')).toBeInTheDocument();
    expect(screen.getByTestId('leave')).toBeInTheDocument();
  });

  it('takes tiles nobody can see out of the tab order', () => {
    h.size = { width: 358, height: 5 };
    render(<Stage />);
    expect(screen.getByTestId('call-stage')).not.toBeVisible();
  });

  it('shows the chat button with unread messages only while docked', async () => {
    const toggle = vi.fn();
    const { rerender } = render(<Stage />);
    expect(screen.queryByRole('button', { name: /chat/ })).toBeNull();
    h.dockedChat = { visible: false, unread: 3, toggle };
    rerender(<Stage />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Show chat (3 unread)' }),
    );
    expect(toggle).toHaveBeenCalledOnce();
    expect(screen.getByText('3')).toBeInTheDocument();
    h.dockedChat = { visible: true, unread: 3, toggle };
    rerender(<Stage />);
    expect(
      screen.getByRole('button', { name: 'Hide chat' }),
    ).toBeInTheDocument();
  });
});
