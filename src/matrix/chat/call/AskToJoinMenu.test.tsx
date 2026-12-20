import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AskToJoinMenu } from './AskToJoinMenu';
import { useAskToJoin } from './useAskToJoin';

const ME = '@me:s';

const h = vi.hoisted(() => ({
  sendMessage: vi.fn(),
  members: [] as Array<{ userId: string; name: string }>,
  inCall: [] as string[],
  callRoomId: '!call:s',
  mayNotifyRoom: false,
}));

vi.mock('../useMatrixClient', () => ({
  useMatrixClient: () => ({
    client: {
      sendMessage: h.sendMessage,
      // Only the call's room: the open one must not be read.
      getRoom: (roomId: string) =>
        roomId === '!call:s'
          ? {
              getJoinedMembers: () => h.members,
              currentState: { mayTriggerNotifOfType: () => h.mayNotifyRoom },
            }
          : null,
    },
    userId: ME,
    activeRoomId: '!open:s',
    activeRoomUuid: 'open-uuid',
  }),
}));
vi.mock('../useRoomMemberNames', () => ({
  useRoomMemberNames: () => new Map(),
  useRoomMemberImages: () => new Map(),
}));
vi.mock('./useMatrixCall', () => ({
  useMatrixCall: () => ({
    callRoomId: h.callRoomId,
    callRoomUuid: 'call-uuid',
    callMembers: h.inCall.map((userId) => ({ userId })),
  }),
}));

const Menu = () => {
  const [open, setOpen] = useState(true);
  const ask = useAskToJoin();
  return <AskToJoinMenu ask={ask} open={open} onOpenChange={setOpen} />;
};

const rows = (name: string) =>
  screen
    .getAllByRole('listitem')
    .filter((item) => within(item).queryByText(name));
const row = (name: string) => rows(name)[0];
const click = (element: HTMLElement) => userEvent.click(element);
const tick = (item: HTMLElement) => click(within(item).getByRole('checkbox'));
const askButton = () =>
  screen.getByRole('button', { name: /^Ask( \d+ people)?$/ });
const ask = async (...items: HTMLElement[]) => {
  for (const item of items) await tick(item);
  await click(askButton());
};

describe('AskToJoinMenu', () => {
  beforeEach(() => {
    h.sendMessage.mockReset();
    h.sendMessage.mockResolvedValue({});
    h.members = [
      { userId: ME, name: 'Me' },
      { userId: '@bob:s', name: 'Bob Tamm' },
      { userId: '@carol:s', name: 'Carol Saar' },
    ];
    h.inCall = [ME];
    h.callRoomId = '!call:s';
    h.mayNotifyRoom = false;
  });

  it("lists the call room's members who are not in the call", () => {
    h.inCall = [ME, '@carol:s'];
    render(<Menu />);
    expect(screen.getByText('Bob Tamm')).toBeInTheDocument();
    expect(screen.queryByText('Carol Saar')).not.toBeInTheDocument();
    expect(screen.queryByText('Me')).not.toBeInTheDocument();
  });

  it('mentions the person in the room of the call', async () => {
    render(<Menu />);
    await ask(row('Bob Tamm'));
    expect(h.sendMessage).toHaveBeenCalledExactlyOnceWith(
      '!call:s',
      expect.objectContaining({
        body: '@Bob Tamm, join the call',
        'm.mentions': { user_ids: ['@bob:s'] },
      }),
    );
  });

  it('notifies only the one picked of two people with one name', async () => {
    h.members.push({ userId: '@bob2:s', name: 'Bob Tamm' });
    render(<Menu />);
    await ask(rows('Bob Tamm')[1]);
    expect(h.sendMessage.mock.calls[0][1]['m.mentions']).toEqual({
      user_ids: ['@bob2:s'],
    });
  });

  it('asks several people in one message', async () => {
    render(<Menu />);
    await ask(row('Bob Tamm'), row('Carol Saar'));
    expect(h.sendMessage).toHaveBeenCalledExactlyOnceWith(
      '!call:s',
      expect.objectContaining({
        body: '@Bob Tamm, @Carol Saar, join the call',
        'm.mentions': {
          user_ids: expect.arrayContaining(['@bob:s', '@carol:s']),
        },
      }),
    );
    expect(screen.getAllByText('Asked')).toHaveLength(2);
  });

  it('notifies both of two people with one name', async () => {
    h.members.push({ userId: '@bob2:s', name: 'Bob Tamm' });
    render(<Menu />);
    await ask(...rows('Bob Tamm'));
    expect(h.sendMessage.mock.calls[0][1]['m.mentions']).toEqual({
      user_ids: ['@bob:s', '@bob2:s'],
    });
  });

  it('needs someone picked', () => {
    render(<Menu />);
    expect(askButton()).toBeDisabled();
  });

  it('keeps who was picked while the search changes', async () => {
    for (let i = 0; i < 28; i++) {
      h.members.push({ userId: `@p${i}:s`, name: `Person ${i}` });
    }
    render(<Menu />);
    const search = screen.getByRole('searchbox');
    await userEvent.type(search, 'bob');
    await tick(row('Bob Tamm'));
    await userEvent.clear(search);
    await userEvent.type(search, 'person 27');
    await tick(row('Person 27'));
    await click(screen.getByRole('button', { name: 'Ask 2 people' }));
    expect(h.sendMessage.mock.calls[0][1]['m.mentions']).toEqual({
      user_ids: expect.arrayContaining(['@bob:s', '@p27:s']),
    });
  });

  it('asks each person once in a call', async () => {
    const { rerender } = render(<Menu />);
    await ask(row('Bob Tamm'));
    expect(within(row('Bob Tamm')).getByText('Asked')).toBeInTheDocument();
    expect(
      within(row('Bob Tamm')).queryByRole('checkbox'),
    ).not.toBeInTheDocument();
    expect(within(row('Carol Saar')).getByRole('checkbox')).toBeEnabled();

    // They came, and left again.
    h.inCall = [ME, '@bob:s'];
    rerender(<Menu />);
    h.inCall = [ME];
    rerender(<Menu />);
    expect(within(row('Bob Tamm')).getByRole('checkbox')).toBeEnabled();
  });

  it('says so when the message fails, and can be retried at once', async () => {
    h.sendMessage.mockRejectedValueOnce(new Error('offline'));
    render(<Menu />);
    await ask(row('Bob Tamm'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Could not send the message. Please try again.',
    );
    await click(askButton());
    expect(h.sendMessage).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('forgets who was asked once the call is in another room', async () => {
    const { rerender } = render(<Menu />);
    await ask(row('Bob Tamm'));
    h.callRoomId = '!other:s';
    rerender(<Menu />);
    h.callRoomId = '!call:s';
    rerender(<Menu />);
    expect(within(row('Bob Tamm')).getByRole('checkbox')).toBeEnabled();
  });

  it('offers a search only in a longer list', async () => {
    const { unmount } = render(<Menu />);
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    unmount();

    for (let i = 0; i < 6; i++) {
      h.members.push({ userId: `@p${i}:s`, name: `Person ${i}` });
    }
    render(<Menu />);
    await userEvent.type(screen.getByRole('searchbox'), 'carol');
    expect(screen.getByText('Carol Saar')).toBeInTheDocument();
    expect(screen.queryByText('Bob Tamm')).not.toBeInTheDocument();
  });

  it('says when there is nobody left to ask', () => {
    h.inCall = h.members.map((m) => m.userId);
    render(<Menu />);
    expect(
      screen.getByText('Everyone in this chat is already in the call.'),
    ).toBeInTheDocument();
  });

  describe('notify everyone', () => {
    const button = () =>
      screen.getByRole('button', { name: 'Notify everyone' });

    it('is only for people who may use @room', () => {
      render(<Menu />);
      expect(
        screen.queryByRole('button', { name: 'Notify everyone' }),
      ).not.toBeInTheDocument();
    });

    it('sends @room at once in a small room', async () => {
      h.mayNotifyRoom = true;
      render(<Menu />);
      await click(button());
      expect(h.sendMessage).toHaveBeenCalledExactlyOnceWith('!call:s', {
        msgtype: 'm.text',
        body: '@room, join the call',
        'm.mentions': { room: true },
      });
    });

    it('counts as asking everyone', async () => {
      h.mayNotifyRoom = true;
      render(<Menu />);
      await click(button());
      expect(screen.getAllByText('Asked')).toHaveLength(2);
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
      expect(
        screen.getByText('Everyone has been asked to join.'),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', {
          name: /^(Ask( \d+ people)?|Notify.*)$/,
        }),
      ).not.toBeInTheDocument();
    });

    it('starts its confirmation over once someone is picked', async () => {
      h.mayNotifyRoom = true;
      for (let i = 0; i < 6; i++) {
        h.members.push({ userId: `@p${i}:s`, name: `Person ${i}` });
      }
      render(<Menu />);
      await click(button());
      await tick(row('Bob Tamm'));
      expect(button()).toBeInTheDocument();
    });

    it('leaves out those already asked', async () => {
      h.mayNotifyRoom = true;
      render(<Menu />);
      await ask(row('Bob Tamm'));
      await click(screen.getByRole('button', { name: 'Notify the rest' }));
      expect(h.sendMessage).toHaveBeenLastCalledWith('!call:s', {
        msgtype: 'm.text',
        body: 'Everyone else, join the call',
        'm.mentions': { user_ids: ['@carol:s'] },
      });
    });

    it.each([
      ['was asked and joined', true],
      ['joined without being asked', false],
    ])('leaves out someone who %s', async (_, asked) => {
      h.mayNotifyRoom = true;
      const { rerender } = render(<Menu />);
      if (asked) await ask(row('Bob Tamm'));
      h.inCall = [ME, '@bob:s'];
      rerender(<Menu />);
      await click(screen.getByRole('button', { name: 'Notify the rest' }));
      expect(h.sendMessage.mock.lastCall[1]['m.mentions']).toEqual({
        user_ids: ['@carol:s'],
      });
    });

    // The list of members is read when it opens, so they are not in it.
    it('does not send @room once someone new to the room is in the call', async () => {
      h.mayNotifyRoom = true;
      const { rerender } = render(<Menu />);
      h.inCall = [ME, '@new:s'];
      rerender(<Menu />);
      await click(screen.getByRole('button', { name: 'Notify the rest' }));
      expect(h.sendMessage.mock.lastCall[1]['m.mentions']).toEqual({
        user_ids: ['@bob:s', '@carol:s'],
      });
    });

    describe('in a larger room', () => {
      beforeEach(() => {
        h.mayNotifyRoom = true;
        for (let i = 0; i < 3; i++) {
          h.members.push({ userId: `@p${i}:s`, name: `Person ${i}` });
        }
      });

      // As the composer does, from the same size.
      it('asks first', async () => {
        render(<Menu />);
        await click(button());
        expect(screen.getByText('Notify 5 people?')).toBeInTheDocument();
        expect(h.sendMessage).not.toHaveBeenCalled();
        await click(screen.getByRole('button', { name: 'Notify' }));
        expect(h.sendMessage).toHaveBeenCalledOnce();
      });

      it('can be cancelled', async () => {
        render(<Menu />);
        await click(button());
        await click(screen.getByRole('button', { name: 'Cancel' }));
        expect(button()).toBeInTheDocument();
        expect(h.sendMessage).not.toHaveBeenCalled();
      });

      it('ticks everyone it is about to notify, until cancelled', async () => {
        render(<Menu />);
        await tick(row('Bob Tamm'));
        await click(button());
        for (const box of screen.getAllByRole('checkbox')) {
          expect(box).toBeChecked();
        }
        await click(screen.getByRole('button', { name: 'Cancel' }));
        expect(screen.getAllByRole('checkbox', { checked: true })).toEqual([
          within(row('Bob Tamm')).getByRole('checkbox'),
        ]);
      });

      it('names one person left to notify as one', async () => {
        const { rerender } = render(<Menu />);
        await click(button());
        h.inCall = h.members
          .map((m) => m.userId)
          .filter((userId) => userId !== '@bob:s');
        rerender(<Menu />);
        expect(screen.getByText('Notify 1 person?')).toBeInTheDocument();
      });

      it('does not ask again by itself after everyone has joined', async () => {
        const { rerender } = render(<Menu />);
        await click(button());
        h.inCall = h.members.map((m) => m.userId);
        rerender(<Menu />);
        h.inCall = [ME];
        rerender(<Menu />);
        expect(button()).toBeInTheDocument();
        expect(screen.queryAllByRole('checkbox', { checked: true })).toEqual(
          [],
        );
      });

      it('shows everyone it is about to notify, whatever was searched', async () => {
        for (let i = 3; i < 6; i++) {
          h.members.push({ userId: `@p${i}:s`, name: `Person ${i}` });
        }
        render(<Menu />);
        await userEvent.type(screen.getByRole('searchbox'), 'bob');
        expect(screen.getAllByRole('listitem')).toHaveLength(1);
        await click(button());
        expect(screen.getAllByRole('listitem')).toHaveLength(8);
      });

      it('can leave someone out of everyone', async () => {
        render(<Menu />);
        await click(button());
        await tick(row('Bob Tamm'));
        await click(screen.getByRole('button', { name: 'Ask 4 people' }));
        const { user_ids } = h.sendMessage.mock.lastCall[1]['m.mentions'];
        expect(user_ids).toHaveLength(4);
        expect(user_ids).not.toContain('@bob:s');
      });

      it('has nothing that sends where a second click would land', async () => {
        const names = () =>
          screen
            .getAllByRole('button')
            .map((item) => item.textContent)
            .filter(Boolean);
        render(<Menu />);
        expect(names()).toEqual(['Notify everyone', 'Ask']);
        await click(button());
        expect(names()).toEqual(['Cancel', 'Notify']);
      });
    });
  });
});
