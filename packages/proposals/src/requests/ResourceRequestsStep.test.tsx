import { DrawerProvider } from '@/drawer/DrawerContext';
import { useModal } from '@/modal/actions';
import { createTablesStore } from '@/table/store';
import { renderWithProviders } from '@/test/harness';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsResourcesDestroy,
  proposalProposalsResourcesList,
  proposalPublicCallsRetrieve,
} from 'waldur-js-client';

import { ResourceRequestsStep } from './ResourceRequestsStep';

const request = {
  uuid: 'r1',
  url: '/r1/',
  attributes: {},
  limits: {},
  requested_offering: {
    uuid: 'o1',
    offering_name: 'HPC',
    offering_uuid: 'of1',
    components: [],
    options: {
      order: ['qos'],
      options: { qos: { type: 'string', label: 'QoS', required: true } },
    },
  },
};

const FormDialog = () => null;

const renderStep = (props = {}) => {
  const change = vi.fn();
  const renderTemplates = vi.fn(() => <div>Templates</div>);
  renderWithProviders(
    <Provider store={createTablesStore()}>
      <DrawerProvider>
        <ResourceRequestsStep
          proposal={{ uuid: 'p1', call_uuid: 'c1' } as any}
          change={change}
          resourceCount={1}
          isOpen
          FormDialog={FormDialog}
          renderTemplates={renderTemplates}
          {...props}
        />
      </DrawerProvider>
    </Provider>,
  );
  return { change, renderTemplates };
};

const openRowMenu = async () => {
  const row = await screen.findByRole('row', { name: /HPC/ });
  await userEvent.click(within(row).getByRole('button', { name: 'Actions' }));
};

describe('ResourceRequestsStep', () => {
  const { openDialog, confirm } = useModal() as any;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsResourcesList).mockResolvedValue({
      data: [request],
      response: {
        headers: new Headers({
          'x-result-count': '1',
          'content-type': 'application/json',
        }),
      },
    } as any);
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: { uuid: 'c1', offerings: [], resource_templates: [] },
    } as any);
  });

  it('lists the requests, says what they lack and tells the form', async () => {
    const { change } = renderStep();
    expect(await screen.findByText('Missing: QoS')).toBeInTheDocument();
    expect(screen.getByText('1 resource')).toBeInTheDocument();
    await waitFor(() =>
      expect(change).toHaveBeenCalledWith('resources', [request]),
    );
  });

  // It listed every request whichever offering was chosen.
  it('offers no filter', async () => {
    renderStep();
    await screen.findByText('HPC');
    expect(
      screen.queryByRole('button', { name: /filter/i }),
    ).not.toBeInTheDocument();
  });

  it('opens the dialog it is given, to add and to edit', async () => {
    renderStep();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Add resource' }),
    );
    expect(openDialog).toHaveBeenLastCalledWith(
      FormDialog,
      expect.objectContaining({
        resolve: expect.not.objectContaining({ resourceRequest: request }),
      }),
    );
    await openRowMenu();
    await userEvent.click(screen.getByText('Edit'));
    await waitFor(() =>
      expect(openDialog).toHaveBeenLastCalledWith(
        FormDialog,
        expect.objectContaining({
          resolve: expect.objectContaining({ resourceRequest: request }),
        }),
      ),
    );
  });

  it('changes nothing when the change is not confirmed', async () => {
    const confirmChange = vi.fn().mockResolvedValue(false);
    renderStep({ confirmChange });
    await openRowMenu();
    await userEvent.click(screen.getByText('Edit'));
    await waitFor(() =>
      expect(confirmChange).toHaveBeenCalledWith(
        'Change the HPC resource request.',
      ),
    );
    expect(openDialog).not.toHaveBeenCalled();
  });

  it('removes a request once confirmed, with the note given', async () => {
    vi.mocked(confirm).mockResolvedValue(undefined);
    vi.mocked(proposalProposalsResourcesDestroy).mockResolvedValue({} as any);
    renderStep({ changeNote: 'For the applicant.' });
    await openRowMenu();
    await userEvent.click(screen.getByText('Remove'));
    await waitFor(() =>
      expect(proposalProposalsResourcesDestroy).toHaveBeenCalledWith({
        path: { uuid: 'p1', obj_uuid: 'r1' },
      }),
    );
    const body = renderWithProviders(<div>{confirm.mock.calls[0][1]}</div>);
    expect(
      within(body.container).getByText('For the applicant.'),
    ).toBeInTheDocument();
  });

  it('read, offers no change and names nothing missing', async () => {
    renderStep({ readOnly: true, comments: <p>A comment</p> });
    expect(await screen.findByText('HPC')).toBeInTheDocument();
    expect(screen.queryByText('Missing: QoS')).not.toBeInTheDocument();
    expect(screen.queryByText('Add resource')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('A comment')).toBeInTheDocument();
  });

  it('leaves a call with templates to the choice of them', async () => {
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: { uuid: 'c1', offerings: [], resource_templates: [{ url: '/t/' }] },
    } as any);
    const { renderTemplates } = renderStep();
    expect(await screen.findByText('Templates')).toBeInTheDocument();
    expect(renderTemplates).toHaveBeenCalledWith(
      expect.objectContaining({ roundTemplates: [{ url: '/t/' }] }),
    );
    expect(screen.queryByText('Add resource')).not.toBeInTheDocument();
  });
});
