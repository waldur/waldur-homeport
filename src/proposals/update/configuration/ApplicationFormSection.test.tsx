import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  proposalProtectedCallsAvailableComplianceChecklistsList,
  proposalProtectedCallsPartialUpdate,
} from 'waldur-js-client';

import { EditFieldDialog } from '@/form/EditFieldDialog';
import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { getSelectByLabel, openAndSelectOption } from '@/test/select';
import { mockListResponse } from '@/test/utils';

import {
  ApplicationFormSection,
  formatApplicationForm,
  normalizeApplicationForm,
} from './ApplicationFormSection';

describe('formatApplicationForm', () => {
  const call = { compliance_checklist_name: 'Administrative Eligibility' };

  it('turns the stored UUID into an option the picker can display', () => {
    expect(formatApplicationForm('cb2', call)).toEqual({
      uuid: 'cb2',
      name: 'Administrative Eligibility',
    });
  });

  it('keeps a freshly picked checklist as it is', () => {
    const picked = { uuid: 'cb1', name: 'Research Ethics' };
    expect(formatApplicationForm(picked, call)).toBe(picked);
  });

  it('shows nothing selected when no checklist is set', () => {
    expect(formatApplicationForm(null, call)).toBeNull();
    expect(formatApplicationForm(undefined, call)).toBeNull();
  });

  it('falls back to the UUID when the call carries no checklist name', () => {
    expect(
      formatApplicationForm('cb2', { compliance_checklist_name: null }),
    ).toEqual({ uuid: 'cb2', name: 'cb2' });
  });
});

describe('normalizeApplicationForm', () => {
  it('submits the UUID of a picked checklist, not the option object', () => {
    expect(
      normalizeApplicationForm({ uuid: 'cb2', name: 'Administrative' }),
    ).toBe('cb2');
  });

  it('passes an unchanged UUID through', () => {
    expect(normalizeApplicationForm('cb2')).toBe('cb2');
  });

  it('submits null for a cleared checklist', () => {
    expect(normalizeApplicationForm(null)).toBeNull();
    expect(normalizeApplicationForm(undefined)).toBeNull();
    expect(normalizeApplicationForm('')).toBeNull();
  });
});

describe('ApplicationFormSection', () => {
  const call = {
    uuid: 'call-uuid',
    customer_uuid: 'customer-uuid',
    evaluation_start: 'on_submission',
    order_author: 'applicant',
    has_proposals: false,
    compliance_checklist: null,
    compliance_checklist_name: null,
  } as any;

  const openChecklistDialog = async (user, callProps) => {
    renderWithProviders(
      <ApplicationFormSection call={callProps} refetch={vi.fn()} />,
    );
    await user.click(screen.getByTestId('edit-compliance_checklist'));
    const { openDialog } = useModal();
    const [, dialogProps] = vi.mocked(openDialog).mock.lastCall as any;
    renderWithProviders(<EditFieldDialog {...dialogProps} />);
  };

  it('saves the picked form as its UUID', async () => {
    const user = userEvent.setup();
    vi.mocked(
      proposalProtectedCallsAvailableComplianceChecklistsList,
    ).mockResolvedValue(
      mockListResponse([{ uuid: 'cb2', name: 'Administrative Eligibility' }]),
    );
    vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    await openChecklistDialog(user, call);

    await openAndSelectOption(
      user,
      /^Application form/,
      'Administrative Eligibility',
    );
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'call-uuid' },
        body: { compliance_checklist: 'cb2' },
      });
    });
  });

  it("asks only for forms the call may take, not other calls' own", async () => {
    const user = userEvent.setup();
    vi.mocked(
      proposalProtectedCallsAvailableComplianceChecklistsList,
    ).mockResolvedValue(mockListResponse([]));
    await openChecklistDialog(user, call);
    await user.click(
      within(getSelectByLabel(/^Application form/)).getByRole('combobox'),
    );

    await waitFor(() =>
      expect(
        proposalProtectedCallsAvailableComplianceChecklistsList,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({
            customer_uuid: 'customer-uuid',
            call_uuid: 'call-uuid',
          }),
        }),
      ),
    );
  });

  it('opens on the current form and clears it as null', async () => {
    const user = userEvent.setup();
    vi.mocked(
      proposalProtectedCallsAvailableComplianceChecklistsList,
    ).mockResolvedValue(mockListResponse([]));
    vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    await openChecklistDialog(user, {
      ...call,
      compliance_checklist: 'cb2',
      compliance_checklist_name: 'Administrative Eligibility',
    });

    // The stored UUID is shown as the form's name, not as an empty box.
    const picker = getSelectByLabel(/^Application form/);
    expect(
      within(picker).getAllByText('Administrative Eligibility').length,
    ).toBeGreaterThan(0);

    await user.click(within(picker).getByRole('combobox'));
    await user.keyboard('{Backspace}');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'call-uuid' },
        body: { compliance_checklist: null },
      });
    });
  });
});

describe('ApplicationFormSection lock', () => {
  it('cannot be changed once the call has proposals', () => {
    renderWithProviders(
      <ApplicationFormSection
        call={
          {
            uuid: 'call-uuid',
            has_proposals: true,
            compliance_checklist: 'cb2',
            compliance_checklist_name: 'Administrative Eligibility',
          } as any
        }
        refetch={vi.fn()}
      />,
    );
    expect(screen.getByText('Administrative Eligibility')).toBeInTheDocument();
    expect(screen.getByTestId('edit-compliance_checklist')).toBeDisabled();
  });
});
