import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  matrixRoomsEligibleCustomersList,
  matrixRoomsEligibleProjectsList,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { AdminCreateMatrixRoomDialog } from './AdminCreateMatrixRoomDialog';

const ORGANIZATIONS = mockListResponse([
  { uuid: 'c1', name: 'Org One' },
  { uuid: 'c2', name: 'Org Two' },
]);

const PROJECTS = mockListResponse([
  { uuid: 'p1', name: 'Alpha', customer_uuid: 'c1', customer_name: 'Org One' },
]);

const optionLabels = async () =>
  (await screen.findAllByRole('option')).map((option) => option.textContent);

const openPicker = async (user, index: number) =>
  user.click((await screen.findAllByRole('combobox'))[index]);

describe('AdminCreateMatrixRoomDialog', () => {
  beforeEach(() => {
    vi.mocked(matrixRoomsEligibleCustomersList)
      .mockReset()
      .mockResolvedValue(ORGANIZATIONS);
    vi.mocked(matrixRoomsEligibleProjectsList)
      .mockReset()
      .mockResolvedValue(PROJECTS);
    // The option loader logs a failed request.
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('offers the eligible organizations and the projects of the chosen one', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminCreateMatrixRoomDialog resolve={{}} />);

    await openPicker(user, 0);
    expect(await optionLabels()).toEqual(['Org One', 'Org Two']);
    expect(matrixRoomsEligibleCustomersList).toHaveBeenCalled();

    await user.click(screen.getByRole('option', { name: 'Org One' }));
    await openPicker(user, 1);
    expect(await optionLabels()).toEqual(['Alpha']);
    expect(matrixRoomsEligibleProjectsList).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ customer_uuid: 'c1' }),
      }),
    );
  });

  it('searches organizations and projects on the server', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminCreateMatrixRoomDialog resolve={{}} />);

    await openPicker(user, 0);
    await user.keyboard('one');
    await vi.waitFor(() =>
      expect(matrixRoomsEligibleCustomersList).toHaveBeenLastCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({ name: 'one' }),
        }),
      ),
    );

    await user.click(await screen.findByRole('option', { name: 'Org One' }));
    await openPicker(user, 1);
    await user.keyboard('alp');
    await vi.waitFor(() =>
      expect(matrixRoomsEligibleProjectsList).toHaveBeenLastCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({ customer_uuid: 'c1', name: 'alp' }),
        }),
      ),
    );
  });

  it('offers a reload instead of claiming there are no organizations when loading fails', async () => {
    vi.mocked(matrixRoomsEligibleCustomersList).mockRejectedValueOnce(
      new Error('Server error'),
    );
    const user = userEvent.setup();
    renderWithProviders(<AdminCreateMatrixRoomDialog resolve={{}} />);

    await openPicker(user, 0);
    await user.click(await screen.findByRole('button', { name: 'Reload' }));
    await openPicker(user, 0);

    expect(await optionLabels()).toEqual(['Org One', 'Org Two']);
  });

  it('keeps the chosen organization when its projects fail to load', async () => {
    vi.mocked(matrixRoomsEligibleProjectsList).mockRejectedValueOnce(
      new Error('Server error'),
    );
    const user = userEvent.setup();
    renderWithProviders(<AdminCreateMatrixRoomDialog resolve={{}} />);

    await openPicker(user, 0);
    await user.click(await screen.findByRole('option', { name: 'Org One' }));
    await openPicker(user, 1);
    await user.click(await screen.findByRole('button', { name: 'Reload' }));

    expect(screen.getByText('Org One')).toBeInTheDocument();
    await openPicker(user, 1);
    expect(await optionLabels()).toEqual(['Alpha']);
  });
});
