import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FC, PropsWithChildren, useContext, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/drawer/actions', () => ({
  useDrawer: () => ({ openDrawer: vi.fn(), closeDrawer: vi.fn() }),
  useIsDrawerOpenWith: () => h.drawerOpen,
}));

vi.mock('@/support/openSupportDrawer', () => ({
  openSupportDrawer: vi.fn(),
}));

const h = vi.hoisted(() => ({
  callState: 'idle' as string,
  callRoomId: null as string | null,
  callRoomUuid: null as string | null,
  rooms: [] as any[],
  callViewMountCount: 0,
  drawerOpen: false,
}));

vi.mock('./useMatrixCall', () => ({
  useMatrixCall: () => ({
    callState: h.callState,
    callRoomId: h.callRoomId,
    callRoomUuid: h.callRoomUuid,
    credentials: null,
    callMembers: [],
    rtcAvailable: true,
    error: null,
    startCall: vi.fn(),
    endCall: vi.fn(),
    markConnected: vi.fn(),
  }),
}));

vi.mock('../useAllMatrixRooms', () => ({
  useAllMatrixRooms: () => ({
    rooms: h.rooms,
    totalUnread: 0,
    isLoading: false,
  }),
}));

vi.mock('./MatrixCallView', () => {
  const MockCallView: FC = () => {
    // useState initializer runs exactly once per mount — count via that
    // instead of useEffect to keep the mock dependency-free.
    useState(() => {
      h.callViewMountCount += 1;
      return 0;
    });
    return <div data-testid="call-view" />;
  };
  return { __esModule: true, default: MockCallView };
});

import { DOCK_WAIT_MS, MatrixCallHost } from './MatrixCallHost';
import { MatrixCallPortalContext } from './MatrixCallPortalContext';
import { MatrixCallPortalProvider } from './MatrixCallPortalProvider';

const wrapper: FC<PropsWithChildren> = ({ children }) => (
  <MatrixCallPortalProvider>{children}</MatrixCallPortalProvider>
);

const PopOut: FC = () => (
  <button onClick={useContext(MatrixCallPortalContext).requestTogglePopOut}>
    Pop out
  </button>
);

const RegisterSlot: FC<{ roomId: string }> = ({ roomId }) => {
  const { registerSlot, unregisterSlot } = useContext(MatrixCallPortalContext);
  useEffect(() => {
    const el = document.createElement('div');
    el.setAttribute('data-testid', 'external-slot');
    document.body.appendChild(el);
    registerSlot(roomId, el);
    return () => {
      unregisterSlot(roomId);
      el.remove();
    };
  }, [registerSlot, unregisterSlot, roomId]);
  return null;
};

beforeEach(() => {
  h.callState = 'idle';
  h.callRoomId = null;
  h.callRoomUuid = null;
  h.callViewMountCount = 0;
  h.drawerOpen = false;
  h.rooms = [
    {
      uuid: 'uuid-1',
      state: 'active',
      room_name: 'Project Alpha',
      room_id: '!abc:s',
    },
  ];
});

afterEach(() => {
  // eslint-disable-next-line no-restricted-syntax, testing-library/no-node-access
  const slots = document.querySelectorAll('[data-testid="external-slot"]');
  slots.forEach((el) => el.remove());
});

describe('MatrixCallHost', () => {
  it('renders nothing when callState is idle', () => {
    render(<MatrixCallHost />, { wrapper });
    expect(screen.queryByTestId('call-view')).toBeNull();
  });

  it('portals MatrixCallView into the registered slot when its roomId matches callRoomId', async () => {
    h.callState = 'connected';
    h.callRoomId = '!abc:s';
    h.callRoomUuid = 'uuid-1';
    render(
      <>
        <RegisterSlot roomId="!abc:s" />
        <MatrixCallHost />
      </>,
      { wrapper },
    );
    const slot = screen.getByTestId('external-slot');
    // The call view is a lazy chunk; it lands after the first paint.
    await waitFor(() =>
      // eslint-disable-next-line testing-library/no-node-access
      expect(slot.querySelector('[data-testid="call-view"]')).not.toBeNull(),
    );
    // Widget chrome should NOT be visible when slot matches.
    expect(screen.queryByText('Project Alpha')).toBeNull();
  });

  it('portals MatrixCallView into the floating widget when no slot matches', async () => {
    h.callState = 'connected';
    h.callRoomId = '!abc:s';
    h.callRoomUuid = 'uuid-1';
    render(<MatrixCallHost />, { wrapper });
    expect(screen.getByText('Project Alpha')).toBeInTheDocument();
    const target = screen.getByTestId('call-widget-portal-target');
    await waitFor(() =>
      // eslint-disable-next-line testing-library/no-node-access
      expect(target.querySelector('[data-testid="call-view"]')).not.toBeNull(),
    );
  });

  describe('popped out', () => {
    let popup: HTMLIFrameElement;
    const popOut = async () => {
      h.callState = 'connected';
      h.callRoomId = '!abc:s';
      const ui = () => (
        <>
          <MatrixCallHost />
          <PopOut />
        </>
      );
      const { rerender, unmount } = render(ui(), { wrapper });
      await screen.findByTestId('call-view');
      await userEvent.click(screen.getByRole('button', { name: 'Pop out' }));
      const { body } = popup.contentDocument!;
      await within(body).findByTestId('call-view');
      return { body, rerender: () => rerender(ui()), unmount };
    };

    beforeEach(() => {
      popup = document.createElement('iframe');
      document.body.appendChild(popup);
      vi.stubGlobal('documentPictureInPicture', {
        requestWindow: () => Promise.resolve(popup.contentWindow),
      });
      document.documentElement.dataset.theme = 'dark';
    });
    afterEach(() => {
      cleanup();
      popup.remove();
      delete document.documentElement.dataset.theme;
      vi.unstubAllGlobals();
    });

    it('has the theme and brand colours of the page, and follows them', async () => {
      const page = document.documentElement;
      page.style.setProperty('--brand-600', 'teal');
      await popOut();
      const { dataset, style } = popup.contentDocument!.documentElement;
      expect(dataset.theme).toBe('dark');
      expect(style.getPropertyValue('--brand-600')).toBe('teal');
      page.dataset.theme = 'light';
      await waitFor(() => expect(dataset.theme).toBe('light'));
      page.style.removeProperty('--brand-600');
    });

    it('closes the window when the call ends', async () => {
      const { rerender } = await popOut();
      const close = vi.spyOn(popup.contentWindow!, 'close');
      h.callState = 'error';
      rerender();
      expect(close).not.toHaveBeenCalled();
      h.callState = 'idle';
      rerender();
      expect(close).toHaveBeenCalled();
    });

    it('closes the window when the chat goes, as on signing out', async () => {
      const { unmount } = await popOut();
      const close = vi.spyOn(popup.contentWindow!, 'close');
      unmount();
      expect(close).toHaveBeenCalled();
    });

    // The browser strips the event handlers of what is left in the window.
    it('takes the call back before the window is gone', async () => {
      const { body } = await popOut();
      let left: HTMLElement | null = null;
      popup.contentWindow!.addEventListener('pagehide', () => {
        left = within(body).queryByTestId('call-view');
      });
      act(() => {
        popup.contentWindow!.dispatchEvent(new Event('pagehide'));
      });
      expect(left).toBeNull();
      expect(screen.getByTestId('call-view')).toBeInTheDocument();
    });
  });

  it('keeps MatrixCallView mounted across target switches', async () => {
    h.callState = 'connected';
    h.callRoomId = '!abc:s';
    h.callRoomUuid = 'uuid-1';
    // Keep MatrixCallHost at position 0 of the fragment across rerenders so
    // React reconciles it in place instead of unmounting.
    const Harness: FC<{ withSlot: boolean }> = ({ withSlot }) => (
      <>
        <MatrixCallHost />
        {withSlot && <RegisterSlot roomId="!abc:s" />}
      </>
    );
    const { rerender } = render(<Harness withSlot={false} />, { wrapper });
    await waitFor(() => expect(h.callViewMountCount).toBe(1));
    rerender(<Harness withSlot={true} />);
    await act(async () => {});
    expect(h.callViewMountCount).toBe(1);
  });

  describe('joined from a toast, which opens the drawer', () => {
    const Harness: FC<{ withSlot?: boolean }> = ({ withSlot }) => (
      <>
        <MatrixCallHost />
        {withSlot && <RegisterSlot roomId="!abc:s" />}
      </>
    );
    const widget = () => screen.queryByTestId('call-widget-portal-target');
    const join = () => {
      const view = render(<Harness />, { wrapper });
      h.callState = 'discovering';
      h.callRoomId = '!abc:s';
      h.drawerOpen = true;
      view.rerender(<Harness />);
      return view;
    };

    it('keeps the widget away until the drawer has the call', () => {
      const { rerender } = join();
      expect(widget()).toBeNull();
      // The call can connect before the drawer has loaded.
      h.callState = 'connected';
      rerender(<Harness />);
      expect(widget()).toBeNull();

      rerender(<Harness withSlot />);
      expect(widget()).toBeNull();
      // From here on the widget is for a call whose room is not on screen.
      rerender(<Harness />);
      expect(widget()).toBeInTheDocument();
    });

    it('shows the widget if the drawer is closed first', () => {
      const { rerender } = join();
      h.drawerOpen = false;
      rerender(<Harness />);
      expect(widget()).toBeInTheDocument();
    });

    it('shows the widget if the drawer never takes the call', () => {
      vi.useFakeTimers();
      try {
        join();
        act(() => vi.advanceTimersByTime(DOCK_WAIT_MS));
        expect(widget()).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('waits again for the next call', () => {
      const { rerender } = join();
      rerender(<Harness withSlot />);
      rerender(<Harness />);
      h.callState = 'idle';
      rerender(<Harness />);
      h.callState = 'discovering';
      rerender(<Harness />);
      expect(widget()).toBeNull();
    });
  });
});
