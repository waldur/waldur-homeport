import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceProviderOfferingsRetrieve,
  marketplaceProviderOfferingsUpdateOptions,
  marketplaceProviderOfferingsUpdateResourceOptions,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { MoveOptionAction } from './MoveOptionAction';

// Expose the tooltip as an attribute; the real one only renders on hover.
vi.mock('@/resource/actions/ActionItem', () => ({
  ActionItem: ({ title, action, disabled, tooltip }) => (
    <button disabled={disabled} data-tooltip={tooltip} onClick={action}>
      {title}
    </button>
  ),
}));

const optionsData = {
  order: ['backups', 'account', 'size'],
  options: {
    backups: { type: 'boolean', label: 'Backups' },
    account: {
      type: 'string',
      label: 'Account',
      visible_if: { field: 'backups', values: [true] },
    },
    size: { type: 'integer', label: 'Size', min: 1 },
  },
};

const offering: any = {
  uuid: 'off-1',
  options: optionsData,
  resource_options: optionsData,
};

const renderMove = (
  optionKey: string,
  direction: 'up' | 'down',
  type: 'options' | 'resource_options' = 'options',
  refetch = vi.fn(),
) =>
  renderWithProviders(
    <MoveOptionAction
      offering={offering}
      optionKey={optionKey}
      type={type}
      direction={direction}
      refetch={refetch}
    />,
  );

describe('MoveOptionAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(marketplaceProviderOfferingsUpdateOptions).mockResolvedValue(
      {} as any,
    );
    vi.mocked(
      marketplaceProviderOfferingsUpdateResourceOptions,
    ).mockResolvedValue({} as any);
    // The offering as saved: the same as the one rendered, unless a test
    // says otherwise.
    vi.mocked(marketplaceProviderOfferingsRetrieve).mockResolvedValue({
      data: offering,
    } as any);
  });

  it('saves the new order and every option unchanged', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    renderMove('size', 'up', 'options', refetch);

    await user.click(screen.getByRole('button', { name: 'Move up' }));

    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(marketplaceProviderOfferingsUpdateOptions).toHaveBeenCalledWith({
      path: { uuid: 'off-1' },
      body: {
        options: {
          order: ['backups', 'size', 'account'],
          options: optionsData.options,
        },
      },
    });
  });

  it('saves resource options through their own endpoint', async () => {
    const user = userEvent.setup();
    renderMove('account', 'down', 'resource_options');

    await user.click(screen.getByRole('button', { name: 'Move down' }));

    await waitFor(() =>
      expect(
        marketplaceProviderOfferingsUpdateResourceOptions,
      ).toHaveBeenCalledWith({
        path: { uuid: 'off-1' },
        body: {
          resource_options: {
            order: ['backups', 'size', 'account'],
            options: optionsData.options,
          },
        },
      }),
    );
    expect(marketplaceProviderOfferingsUpdateOptions).not.toHaveBeenCalled();
  });

  it('works the move out from the offering as saved, not as rendered', async () => {
    // Size was moved up once and saved, but the page has not refreshed yet,
    // so it still renders size last. Moving it up again must build on the
    // saved order instead of sending the rendered one, which would undo it.
    vi.mocked(marketplaceProviderOfferingsRetrieve).mockResolvedValue({
      data: {
        ...offering,
        options: { ...optionsData, order: ['backups', 'size', 'account'] },
      },
    } as any);
    const user = userEvent.setup();
    renderMove('size', 'up');

    await user.click(screen.getByRole('button', { name: 'Move up' }));

    await waitFor(() =>
      expect(marketplaceProviderOfferingsUpdateOptions).toHaveBeenCalledWith({
        path: { uuid: 'off-1' },
        body: {
          options: {
            order: ['size', 'backups', 'account'],
            options: optionsData.options,
          },
        },
      }),
    );
  });

  it('makes two quick moves one after the other', async () => {
    // The server's copy of the offering, changed by each save. The first
    // save is held until the second move has been clicked.
    let saved: any = optionsData;
    vi.mocked(marketplaceProviderOfferingsRetrieve).mockImplementation(() =>
      Promise.resolve({ data: { ...offering, options: saved } } as any),
    );
    let releaseFirst: () => void;
    const firstSaved = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    vi.mocked(marketplaceProviderOfferingsUpdateOptions)
      .mockImplementationOnce(async ({ body }: any) => {
        await firstSaved;
        saved = body.options;
        return {} as any;
      })
      .mockImplementation(({ body }: any) => {
        saved = body.options;
        return Promise.resolve({} as any);
      });

    // Size moved up twice, the second time from the menu opened again
    // before the first save returned: two instances of the same action.
    const user = userEvent.setup();
    renderWithProviders(
      <>
        {[1, 2].map((n) => (
          <MoveOptionAction
            key={n}
            offering={offering}
            optionKey="size"
            type="options"
            direction="up"
            refetch={vi.fn()}
          />
        ))}
      </>,
    );
    const [first, second] = screen.getAllByRole('button', { name: 'Move up' });
    await user.click(first);
    await user.click(second);
    // The second move waits for the first to be saved before reading.
    expect(marketplaceProviderOfferingsRetrieve).toHaveBeenCalledTimes(1);

    releaseFirst();
    await waitFor(() =>
      expect(marketplaceProviderOfferingsUpdateOptions).toHaveBeenCalledTimes(
        2,
      ),
    );
    // backups, account, size → size past account → size past backups.
    expect(saved.order).toEqual(['size', 'backups', 'account']);
  });

  it('is disabled with the reason when the move breaks a rule', () => {
    renderMove('account', 'up');
    const button = screen.getByRole('button', { name: 'Move up' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute(
      'data-tooltip',
      'It must stay after Backups, which its "Show only when" rule depends on.',
    );
  });

  it('is disabled at the end of the list', () => {
    renderMove('size', 'down');
    const button = screen.getByRole('button', { name: 'Move down' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute(
      'data-tooltip',
      'This is the last input of its group.',
    );
  });
});
