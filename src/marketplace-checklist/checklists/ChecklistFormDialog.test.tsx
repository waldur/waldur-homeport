import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { checklistsAdminPartialUpdate } from 'waldur-js-client';

import { isExperimentalUiComponentsVisible } from '@/marketplace/utils';
import { renderWithProviders } from '@/test/harness';
import { getSelectByLabel } from '@/test/select';

import { ChecklistFormDialog } from './ChecklistFormDialog';

vi.mock('@/marketplace/utils', () => ({
  isExperimentalUiComponentsVisible: vi.fn(),
}));

const openTypeOptions = async (experimental: boolean) => {
  vi.mocked(isExperimentalUiComponentsVisible).mockReturnValue(experimental);
  const user = userEvent.setup();
  renderWithProviders(<ChecklistFormDialog resolve={{ refetch: vi.fn() }} />);
  await user.click(
    within(getSelectByLabel('Checklist type')).getByRole('combobox'),
  );
  return (await screen.findAllByRole('option')).map((o) => o.textContent);
};

describe('ChecklistFormDialog', () => {
  // Feedback checklists are authored through the survey wizard, which owns
  // their questions; one made here would have no survey to belong to.
  it.each([true, false])(
    'offers no feedback survey type (experimental UI: %s)',
    async (experimental) => {
      const options = await openTypeOptions(experimental);

      expect(options).toContain('Project metadata');
      expect(options).not.toContain('Feedback survey');
    },
  );

  it('offers the workflow step form, and no project compliance, for a new checklist', async () => {
    const options = await openTypeOptions(true);

    expect(options).toContain('Workflow step form');
    expect(options).not.toContain('Project compliance');
  });

  it('keeps the type of an existing project compliance checklist', async () => {
    vi.mocked(isExperimentalUiComponentsVisible).mockReturnValue(false);
    vi.mocked(checklistsAdminPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    const user = userEvent.setup();
    renderWithProviders(
      <ChecklistFormDialog
        resolve={{ checklistUuid: 'checklist-uuid', refetch: vi.fn() }}
        initialValues={{
          name: 'GDPR',
          checklist_type: 'project_compliance',
          description: '',
        }}
      />,
    );

    expect(
      within(getSelectByLabel('Checklist type')).getByText(
        'Project compliance',
      ),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Checklist name/), ' 2026');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(checklistsAdminPartialUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            name: 'GDPR 2026',
            checklist_type: 'project_compliance',
          }),
        }),
      );
    });
  });

  it('sends a blank description when the checklist description is cleared', async () => {
    vi.mocked(isExperimentalUiComponentsVisible).mockReturnValue(false);
    vi.mocked(checklistsAdminPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    const user = userEvent.setup();
    renderWithProviders(
      <ChecklistFormDialog
        resolve={{ checklistUuid: 'checklist-uuid', refetch: vi.fn() }}
        initialValues={{
          name: 'GDPR',
          checklist_type: 'project_metadata',
          description: 'Collects project details',
        }}
      />,
    );

    await user.clear(screen.getByLabelText('Description'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(checklistsAdminPartialUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { uuid: 'checklist-uuid' },
          body: expect.objectContaining({ description: '' }),
        }),
      );
    });
  });
});
