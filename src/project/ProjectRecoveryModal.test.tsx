import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DateTime } from 'luxon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Project, projectsRecover } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ProjectRecoveryModal } from './ProjectRecoveryModal';

const day = (days: number) => DateTime.now().plus({ days }).toISODate();

const renderModal = (dates: Partial<Project>) =>
  renderWithProviders(
    <ProjectRecoveryModal
      resolve={{
        project: { uuid: 'p', name: 'P', is_removed: true, ...dates } as any,
      }}
    />,
  );

const submit = () =>
  userEvent.click(screen.getByRole('button', { name: 'Recover Project' }));

describe('ProjectRecoveryModal', () => {
  beforeEach(() => {
    vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
    // Rejected, so the success path does not reload the page.
    vi.mocked(projectsRecover).mockReset().mockRejectedValue(new Error('stop'));
  });

  it('asks for an end date when the current one has passed', async () => {
    renderModal({ end_date: day(0), effective_end_date: day(0) });
    expect(
      screen.getByText(/Without a later one, the project would be removed/),
    ).toBeInTheDocument();
    await submit();
    expect(projectsRecover).not.toHaveBeenCalled();
  });

  const enterDate = async (date: string) => {
    const input = screen.getByRole('textbox', { name: /End date/ });
    await userEvent.type(input, date);
    await userEvent.tab();
  };
  const expired = { end_date: day(-9), effective_end_date: day(-9) };

  it('recovers an expired project with a later end date', async () => {
    renderModal(expired);
    await enterDate(day(1));
    await submit();
    await waitFor(() =>
      expect(vi.mocked(projectsRecover).mock.calls[0]?.[0].body).toEqual({
        end_date: day(1),
      }),
    );
  });

  it.each([
    ['tomorrow without a grace period', {}, 1],
    ['today with a grace period', { customer_grace_period_days: 3 }, 0],
    [
      "tomorrow when the project turns its organization's grace period off",
      { grace_period_days: 0, customer_grace_period_days: 3 },
      1,
    ],
  ])('offers end dates from %s', (_, grace, earliest) => {
    renderModal({ ...expired, ...grace });
    expect(screen.getByRole('textbox')).toHaveAttribute(
      'data-min',
      day(earliest),
    );
  });

  it.each([
    ['no end date', {}],
    [
      'a grace period still open',
      { end_date: day(-2), effective_end_date: day(3) },
    ],
  ])('keeps the end date optional with %s', async (_, dates) => {
    renderModal(dates);
    expect(screen.getByText('End date (optional)')).toBeInTheDocument();
    await submit();
    await waitFor(() => expect(projectsRecover).toHaveBeenCalledTimes(1));
  });
});
