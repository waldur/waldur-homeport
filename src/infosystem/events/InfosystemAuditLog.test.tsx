import { screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eventsList } from 'waldur-js-client';

import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { getEventTypes, InfosystemAuditLog } from './InfosystemAuditLog';

vi.mock('../workspace/useCurrentInfosystem', () => ({
  useCurrentInfosystem: () => ({
    data: {
      uuid: 'is-1',
      url: 'https://example.com/api/infosystems/is-1/',
      name: 'Lab three-tier',
    },
  }),
}));

const EVENT = {
  uuid: 'e-1',
  created: '2026-11-25T08:00:00Z',
  event_type: 'dr_gate_cleared',
  message: 'Gate Release for recovery of Lab three-tier was cleared.',
  context: { user_full_name: 'Approver A' },
};

const renderLog = () =>
  renderWithProviders(
    <Provider store={store}>
      <InfosystemAuditLog />
    </Provider>,
  );

describe('Infosystem audit log', () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists the infosystem's events, by its url as the scope", async () => {
    vi.mocked(eventsList).mockResolvedValue(mockListResponse([EVENT]));
    renderLog();
    expect(
      await screen.findByText(
        'Gate Release for recovery of Lab three-tier was cleared.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Approver A')).toBeInTheDocument();
    expect(eventsList).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({
          scope: 'https://example.com/api/infosystems/is-1/',
        }),
      }),
    );
  });

  it('says so while nothing has happened to it yet', async () => {
    vi.mocked(eventsList).mockResolvedValue(mockListResponse([]));
    renderLog();
    await waitFor(() => expect(eventsList).toHaveBeenCalled());
    expect((await screen.findAllByText(/no events/i)).length).toBeGreaterThan(
      0,
    );
  });

  it('turns the kinds picked into their event types', () => {
    expect(getEventTypes()).toBeUndefined();
    expect(
      getEventTypes([
        { value: 'roles', label: 'Roles' },
        { value: 'dr', label: 'Disaster recovery' },
      ]),
    ).toEqual(expect.arrayContaining(['role_granted', 'dr_gate_cleared']));
  });
});
