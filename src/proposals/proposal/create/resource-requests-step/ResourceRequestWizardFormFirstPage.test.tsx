import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form, FormSpy } from 'react-final-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalPublicCallsRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import {
  countRequestsByOffering,
  ResourceRequestWizardFormFirstPage,
} from './ResourceRequestWizardFormFirstPage';

// Every request of the proposal, as the shared query returns them.
const resourceRows = vi.hoisted(() => ({ current: undefined as any }));
vi.mock('@/proposals/useProposalResourceRows', () => ({
  // Disabled without a proposal, as the real hook is.
  useProposalResourceRows: (uuid?: string) => ({
    data: uuid ? resourceRows.current : undefined,
  }),
}));

const premium = {
  uuid: 'call-offering-premium',
  offering_name: 'HPC Premium Allocation',
  plan: 'https://example.org/api/marketplace-plans/plan-premium/',
};
const slurm = {
  uuid: 'call-offering-slurm',
  offering_name: 'SLURM HPC Allocation',
  plan: 'https://example.org/api/marketplace-plans/plan-slurm/',
};
const request = (uuid: string, offering: { uuid: string }) => ({
  uuid,
  requested_offering: { uuid: offering.uuid },
});

const renderPage = ({
  initialValues = {},
  data = { call: { uuid: 'call-1' } },
}: { initialValues?: any; data?: any } = {}) => {
  let values: any;
  renderWithProviders(
    <Form onSubmit={vi.fn()} initialValues={initialValues}>
      {() => (
        <>
          <ResourceRequestWizardFormFirstPage
            title="Edit"
            step={0}
            steps={[{ key: 'offering', label: 'Choose', completed: false }]}
            onPrev={vi.fn()}
            onStep={vi.fn()}
            data={data}
          />
          <FormSpy subscription={{ values: true }}>
            {(state) => {
              values = state.values;
              return null;
            }}
          </FormSpy>
        </>
      )}
    </Form>,
  );
  return () => values;
};

const NOTICE = /Already requested in this proposal/;

describe('countRequestsByOffering', () => {
  it('counts the requests per call offering, leaving out the one edited', () => {
    const counts = countRequestsByOffering(
      [request('r1', premium), request('r2', premium), request('r3', slurm)],
      'r3',
    );
    expect(counts.get(premium.uuid)).toBe(2);
    expect(counts.get(slurm.uuid)).toBeUndefined();
    expect(countRequestsByOffering(undefined).size).toBe(0);
  });
});

describe('ResourceRequestWizardFormFirstPage', () => {
  beforeEach(() => {
    resourceRows.current = undefined;
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: { offerings: [premium, slurm] },
    } as any);
  });

  // Moving an item to another offering carried the old offering's amounts
  // along, and the backend refused the save for naming components the new
  // offering does not have.
  it('drops the amounts and options when another offering is chosen', async () => {
    const values = renderPage({
      initialValues: {
        offering: premium,
        plan: premium.plan,
        limits: { cpu_hours: 15000, gpu_hours: 3000 },
        attributes: { prepaid_duration_months: 6 },
      },
    });

    const user = userEvent.setup();
    // Named, so assistive technology can tell what the picker is for.
    await user.click(await screen.findByRole('combobox', { name: 'Offering' }));
    await user.click(await screen.findByText('SLURM HPC Allocation'));

    await waitFor(() => expect(values().offering.uuid).toBe(slurm.uuid));
    expect(values().plan).toBe(slurm.plan);
    expect(values().limits).toEqual({});
    expect(values().attributes).toEqual({});
  });

  it('drops the purchase order when another offering is chosen', async () => {
    const values = renderPage({
      initialValues: {
        offering: premium,
        purchase_order_reference: 'PO-1',
        attachment: new File(['po'], 'po.pdf'),
      },
    });

    const user = userEvent.setup();
    await user.click(await screen.findByRole('combobox', { name: 'Offering' }));
    await user.click(await screen.findByText('SLURM HPC Allocation'));

    await waitFor(() => expect(values().offering.uuid).toBe(slurm.uuid));
    expect(values().purchase_order_reference).toBeFalsy();
    expect(values().attachment).toBeFalsy();
  });

  // Left empty, the save would wipe the stored reference and amounts.
  it('brings the saved values back when the saved offering is chosen again', async () => {
    const saved = {
      plan: { uuid: 'plan-premium' },
      limits: { cpu_hours: 15000 },
      attributes: { partition: 'gpu' },
      purchase_order_reference: 'PO-1',
    };
    const values = renderPage({
      initialValues: { offering: premium, ...saved },
    });

    const user = userEvent.setup();
    const picker = await screen.findByRole('combobox', { name: 'Offering' });
    await user.click(picker);
    await user.click(await screen.findByText('SLURM HPC Allocation'));
    await waitFor(() => expect(values().offering.uuid).toBe(slurm.uuid));
    expect(values().limits).toEqual({});

    await user.click(picker);
    await user.click(await screen.findByText('HPC Premium Allocation'));
    await waitFor(() => expect(values().offering.uuid).toBe(premium.uuid));
    expect(values()).toMatchObject(saved);
  });

  it("asks for the offerings of the proposal's round", async () => {
    renderPage({ data: { call: { uuid: 'call-1' }, roundUuid: 'round-1' } });
    await screen.findByRole('combobox', { name: 'Offering' });
    expect(proposalPublicCallsRetrieve).toHaveBeenLastCalledWith({
      path: { uuid: 'call-1' },
      query: { round_uuid: 'round-1' },
    });
  });

  it('warns when the proposal already requests the chosen offering', async () => {
    resourceRows.current = [request('r1', premium), request('r2', premium)];
    renderPage({
      initialValues: { offering: premium },
      data: { call: { uuid: 'call-1' }, proposalUuid: 'p1' },
    });

    expect(
      await screen.findByText(
        'You already requested HPC Premium Allocation in this proposal 2 times. Add it again only if you need a separate request.',
      ),
    ).toBeInTheDocument();
  });

  it('blocks a second request for an offering limited to one', async () => {
    const limited = { ...premium, single_request_per_proposal: true };
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: { offerings: [limited, slurm] },
    } as any);
    resourceRows.current = [request('r1', limited), request('r2', slurm)];
    const values = renderPage({
      initialValues: { offering: slurm },
      data: { call: { uuid: 'call-1' }, proposalUuid: 'p1' },
    });

    const user = userEvent.setup();
    await user.click(await screen.findByRole('combobox', { name: 'Offering' }));
    await user.click(
      await screen.findByText('HPC Premium Allocation (already requested)'),
    );

    expect(values().offering.uuid).toBe(slurm.uuid);
  });

  it('says how to change the existing request of a limited offering', async () => {
    const limited = { ...premium, single_request_per_proposal: true };
    resourceRows.current = [request('r1', limited)];
    renderPage({
      initialValues: { offering: limited },
      data: { call: { uuid: 'call-1' }, proposalUuid: 'p1' },
    });

    expect(
      await screen.findByText(
        'This call allows one request for HPC Premium Allocation per proposal. Edit or remove the existing one instead.',
      ),
    ).toBeInTheDocument();
  });

  it('lets a request made before the limit be edited', async () => {
    const limited = { ...premium, single_request_per_proposal: true };
    resourceRows.current = [request('r1', limited), request('r2', limited)];
    renderPage({
      initialValues: { offering: limited },
      data: {
        call: { uuid: 'call-1' },
        proposalUuid: 'p1',
        editingRequestUuid: 'r1',
      },
    });

    expect(
      await screen.findByText(
        'Another request in this proposal already asks for HPC Premium Allocation.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/allows one request/)).not.toBeInTheDocument();
  });

  it('speaks in the singular for one earlier request', async () => {
    resourceRows.current = [request('r1', premium)];
    renderPage({
      initialValues: { offering: premium },
      data: { call: { uuid: 'call-1' }, proposalUuid: 'p1' },
    });

    expect(
      await screen.findByText(
        'You already requested HPC Premium Allocation in this proposal. Add it again only if you need a separate request.',
      ),
    ).toBeInTheDocument();
  });

  it('words the notice for an edit, where nothing is added', async () => {
    resourceRows.current = [request('r1', premium), request('r2', premium)];
    renderPage({
      initialValues: { offering: premium },
      data: {
        call: { uuid: 'call-1' },
        proposalUuid: 'p1',
        editingRequestUuid: 'r1',
      },
    });

    expect(
      await screen.findByText(
        'Another request in this proposal already asks for HPC Premium Allocation.',
      ),
    ).toBeInTheDocument();
  });

  it('does not count the request being edited against itself', async () => {
    resourceRows.current = [request('r1', premium)];
    renderPage({
      initialValues: { offering: premium },
      data: {
        call: { uuid: 'call-1' },
        proposalUuid: 'p1',
        editingRequestUuid: 'r1',
      },
    });

    await screen.findByRole('combobox', { name: 'Offering' });
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });

  it('shows the notice once a requested offering is picked', async () => {
    resourceRows.current = [request('r1', slurm)];
    renderPage({ data: { call: { uuid: 'call-1' }, proposalUuid: 'p1' } });

    const user = userEvent.setup();
    await user.click(await screen.findByRole('combobox', { name: 'Offering' }));
    await user.click(await screen.findByText('SLURM HPC Allocation'));

    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
  });

  it('says nothing without a proposal, as awards and templates pass none', async () => {
    resourceRows.current = [request('r1', premium)];
    renderPage({ initialValues: { offering: premium } });

    await screen.findByRole('combobox', { name: 'Offering' });
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });

  it('keeps quiet when the picker is not shown', async () => {
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: { offerings: [] },
    } as any);
    resourceRows.current = [request('r1', premium)];
    renderPage({
      initialValues: { offering: premium },
      data: { call: { uuid: 'call-1' }, proposalUuid: 'p1' },
    });

    await screen.findByText('There are no offerings to request');
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });

  describe("with the proposal's round", () => {
    const CLOSED =
      "HPC Premium Allocation is not open to this proposal's round. Choose another offering; until then the proposal cannot be submitted.";

    // The round-filtered call no longer lists an offering closed to the round
    // after the request was saved: the picker emptied, and the applicant
    // could not tell this request was what kept the proposal from submitting.
    it('keeps an offering closed to the round selected when editing, and says so', async () => {
      vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
        data: { offerings: [] },
      } as any);
      const values = renderPage({
        initialValues: { offering: premium },
        data: {
          call: { uuid: 'call-1' },
          roundUuid: 'round-1',
          editingRequestUuid: 'r1',
        },
      });

      expect(await screen.findByText(CLOSED)).toBeInTheDocument();
      expect(
        screen.getByRole('combobox', { name: 'Offering' }),
      ).toBeInTheDocument();
      expect(screen.getByText('HPC Premium Allocation')).toBeInTheDocument();
      expect(values().offering.uuid).toBe(premium.uuid);
      expect(
        screen.queryByText('There are no offerings to request'),
      ).not.toBeInTheDocument();
    });

    // The API sends the saved offering with its request options, which
    // react-select would take for a group of choices.
    it('drops the warning once another offering is chosen', async () => {
      vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
        data: { offerings: [slurm] },
      } as any);
      renderPage({
        initialValues: {
          offering: { ...premium, options: { order: [], options: {} } },
        },
        data: {
          call: { uuid: 'call-1' },
          roundUuid: 'round-1',
          editingRequestUuid: 'r1',
        },
      });

      expect(await screen.findByText(CLOSED)).toBeInTheDocument();
      const user = userEvent.setup();
      await user.click(screen.getByRole('combobox', { name: 'Offering' }));
      await user.click(await screen.findByText('SLURM HPC Allocation'));
      await waitFor(() =>
        expect(screen.queryByText(CLOSED)).not.toBeInTheDocument(),
      );
    });

    it('says nothing of the round for an offering it is open to', async () => {
      renderPage({
        initialValues: { offering: premium },
        data: {
          call: { uuid: 'call-1' },
          roundUuid: 'round-1',
          editingRequestUuid: 'r1',
        },
      });

      await screen.findByRole('combobox', { name: 'Offering' });
      expect(screen.queryByText(CLOSED)).not.toBeInTheDocument();
    });

    it('does not blame the round for an offering that lost its plan', async () => {
      vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
        data: { offerings: [{ ...premium, plan: null }, slurm] },
      } as any);
      renderPage({
        initialValues: { offering: premium },
        data: {
          call: { uuid: 'call-1' },
          roundUuid: 'round-1',
          editingRequestUuid: 'r1',
        },
      });

      await screen.findByRole('combobox', { name: 'Offering' });
      expect(screen.queryByText(CLOSED)).not.toBeInTheDocument();
    });

    it('says the round is closed out when the call has offerings for others', async () => {
      vi.mocked(proposalPublicCallsRetrieve).mockImplementation(
        ({ query }: any) =>
          Promise.resolve({
            data: { offerings: query?.round_uuid ? [] : [premium] },
          }) as any,
      );
      renderPage({ data: { call: { uuid: 'call-1' }, roundUuid: 'round-1' } });

      expect(
        await screen.findByText('This call has no offerings for this round.'),
      ).toBeInTheDocument();
      expect(proposalPublicCallsRetrieve).toHaveBeenCalledWith({
        path: { uuid: 'call-1' },
        query: undefined,
      });
    });

    it('says the call has no offerings when it has none for any round', async () => {
      vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
        data: { offerings: [] },
      } as any);
      renderPage({ data: { call: { uuid: 'call-1' }, roundUuid: 'round-1' } });

      expect(
        await screen.findByText(
          'No offerings have been added to this call yet.',
        ),
      ).toBeInTheDocument();
    });
  });
});
