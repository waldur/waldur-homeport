import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsDetachDocuments } from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';

import { DocumentFormat } from '../configuration/documentFormats';

import { UploadDocumentationFiles } from './UploadDocumentationFiles';

const pdf = (name: string, content = '%PDF-1.4') =>
  new File([content], name, { type: 'application/pdf', lastModified: 1 });

const PROPOSAL = {
  uuid: 'p1',
  state: 'draft' as const,
  created_by_uuid: 'u1',
  supporting_documentation: [],
};

const renderUpload = (pending: File[] = []) => {
  const onChange = vi.fn();
  renderWithProviders(
    <UploadDocumentationFiles
      input={{ value: pending, onChange }}
      proposal={PROPOSAL}
    />,
  );
  return onChange;
};

const docx = (name: string) =>
  new File(['PK'], name, {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    lastModified: 1,
  });

describe('UploadDocumentationFiles', () => {
  it('offers every format when the call sets none', () => {
    renderUpload();

    const accept = screen.getByLabelText('Upload files').getAttribute('accept');
    expect(accept).toContain('.pdf');
    expect(accept).toContain('.docx');
    expect(
      screen.getByText('PDF, PNG, JPG/JPEG, DOC, DOCX, ODT (max. 25 MB)'),
    ).toBeInTheDocument();
  });

  it('says how many documents the call needs and how many are missing', () => {
    const renderWith = (attached: number, pending: number, minimum?: number) =>
      renderWithProviders(
        <UploadDocumentationFiles
          input={{
            value: Array.from({ length: pending }, (_, i) => pdf(`p${i}.pdf`)),
            onChange: vi.fn(),
          }}
          proposal={
            {
              ...PROPOSAL,
              supporting_documentation: Array.from(
                { length: attached },
                (_, i) => ({ uuid: `d${i}`, file_name: `d${i}.pdf` }),
              ),
            } as any
          }
          minimum={minimum}
        />,
      ).unmount;

    let unmount = renderWith(0, 0, 3);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Upload at least 3 documents. 3 more are needed.',
    );
    unmount();
    unmount = renderWith(1, 1, 3);
    expect(screen.getByRole('status')).toHaveTextContent('1 more is needed.');
    unmount();
    unmount = renderWith(3, 0, 3);
    expect(screen.getByRole('status')).toHaveTextContent(
      /^Upload at least 3 documents\.$/,
    );
    unmount();
    renderWith(0, 0);
    expect(screen.queryByText(/Upload at least/)).not.toBeInTheDocument();
  });

  it('offers only the formats the call accepts', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <UploadDocumentationFiles
        input={{ value: [], onChange }}
        proposal={PROPOSAL}
        formats={['pdf']}
      />,
    );
    const input = screen.getByLabelText('Upload files');

    expect(input.getAttribute('accept')).toContain('.pdf');
    expect(input.getAttribute('accept')).not.toContain('.docx');
    expect(screen.getByText('PDF (max. 25 MB)')).toBeInTheDocument();

    await userEvent.upload(input, docx('budget.docx'));
    await userEvent.upload(input, pdf('cv.pdf'));

    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    const [files] = onChange.mock.lastCall;
    expect(files.map((file: File) => file.name)).toEqual(['cv.pdf']);
  });

  it('names the page limit where the call takes PDF', () => {
    const upload = (formats?: DocumentFormat[]) => (
      <UploadDocumentationFiles
        input={{ value: [], onChange: vi.fn() }}
        proposal={PROPOSAL}
        formats={formats}
        maxPdfPages={10}
      />
    );
    const { unmount } = renderWithProviders(upload(['pdf', 'docx']));
    expect(
      screen.getByText('PDF, DOCX (max. 25 MB, PDF max. 10 pages)'),
    ).toBeInTheDocument();
    unmount();
    renderWithProviders(upload(['docx']));
    expect(screen.getByText('DOCX (max. 25 MB)')).toBeInTheDocument();
  });

  it('lists a file dropped twice once and says so', async () => {
    const cv = pdf('cv.pdf');
    const onChange = renderUpload([cv]);

    await userEvent.upload(
      screen.getByLabelText('Upload files'),
      pdf('cv.pdf'),
    );

    await waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith(
        'cv.pdf is already in the list.',
      ),
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('refuses a copy of an attached document as it is dropped', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <UploadDocumentationFiles
        input={{ value: [], onChange }}
        proposal={{
          ...PROPOSAL,
          supporting_documentation: [
            {
              uuid: 'd1',
              file: 'cv.pdf',
              file_size: 8,
              created: '2026-12-20T10:00:00Z',
              file_name: 'proposal_project_supporting_documentation/cv.pdf',
              // SHA-256 of "%PDF-1.4"
              file_hash:
                'e16fa5d9b51928755db85b917f0297babaf22c7a47e97d9212adab56e61ba04e',
            },
          ],
        }}
      />,
    );

    await userEvent.upload(
      screen.getByLabelText('Upload files'),
      pdf('renamed.pdf'),
    );

    await waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith(
        expect.stringContaining('already attached'),
      ),
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps the first drop when a second follows before the form re-renders', async () => {
    // The mock onChange never re-renders the field with the new value, as a
    // second drop landing before the form updates would see it.
    const onChange = renderUpload([]);
    const input = screen.getByLabelText('Upload files');

    await userEvent.upload(input, pdf('cv.pdf', '%PDF-1.4 cv'));
    await userEvent.upload(input, pdf('budget.pdf', '%PDF-1.4 budget'));

    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));
    const [files] = onChange.mock.lastCall;
    expect(files.map((file: File) => file.name)).toEqual([
      'cv.pdf',
      'budget.pdf',
    ]);
  });

  it('adds a new file to the pending ones', async () => {
    const cv = pdf('cv.pdf');
    const onChange = renderUpload([cv]);

    await userEvent.upload(
      screen.getByLabelText('Upload files'),
      pdf('budget.pdf', '%PDF-1.4 budget'),
    );

    // The files are hashed before they are listed.
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const [files] = onChange.mock.lastCall;
    expect(files.map((file: File) => file.name)).toEqual([
      'cv.pdf',
      'budget.pdf',
    ]);
  });
});

describe('a file the upload area refuses', () => {
  it('is named in an error with the formats the call accepts', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onChange = vi.fn();
    renderWithProviders(
      <UploadDocumentationFiles
        input={{ value: [], onChange }}
        proposal={PROPOSAL}
        formats={['pdf']}
      />,
    );

    await user.upload(screen.getByLabelText('Upload files'), docx('plan.docx'));

    await waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith(
        'plan.docx was not added: its format is not accepted. Accepted formats: PDF.',
      ),
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is named in an error with the size limit when too large', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const big = pdf('big.pdf');
    Object.defineProperty(big, 'size', { value: 26 * 1024 * 1024 });
    renderUpload();

    await user.upload(screen.getByLabelText('Upload files'), big);

    await waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith(
        'big.pdf was not added: it is larger than 25 MB.',
      ),
    );
  });

  it('names a file the last save could not attach, with why', () => {
    renderWithProviders(
      <UploadDocumentationFiles
        input={{ value: [], onChange: vi.fn() }}
        proposal={PROPOSAL}
        refused={[
          {
            name: 'renamed-docx.pdf',
            reason:
              "This file is not a valid PDF file: its content doesn't match its extension.",
          },
        ]}
      />,
    );
    expect(screen.getByTestId('refused-document')).toHaveTextContent(
      // The server's reason is a sentence of its own, and may hold a colon.
      "renamed-docx.pdf was not attached. This file is not a valid PDF file: its content doesn't match its extension.",
    );
  });
});

describe('removing an attached document', () => {
  const renderAttached = (
    confirmRemoval?: (what: string) => Promise<boolean>,
  ) => {
    const refetch = vi.fn();
    renderWithProviders(
      <UploadDocumentationFiles
        input={{ value: [], onChange: vi.fn() }}
        proposal={
          {
            uuid: 'p1',
            supporting_documentation: [
              { uuid: 'd1', file: '/api/media/d1/', file_name: 'docs/cv.pdf' },
            ],
          } as any
        }
        confirmRemoval={confirmRemoval}
        refetch={refetch}
      />,
    );
    return refetch;
  };
  const remove = () =>
    userEvent.click(screen.getByRole('button', { name: 'Delete attachment' }));

  beforeEach(() => {
    vi.mocked(proposalProposalsDetachDocuments)
      .mockReset()
      .mockResolvedValue({} as any);
  });

  it('removes it at once where the page asks nothing first', async () => {
    const refetch = renderAttached();
    await remove();
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(proposalProposalsDetachDocuments).toHaveBeenCalledWith({
      path: { uuid: 'p1' },
      body: { documents: ['d1'] },
    });
  });

  it('asks the page first, naming the file, and keeps it when declined', async () => {
    const confirmRemoval = vi.fn().mockResolvedValue(false);
    renderAttached(confirmRemoval);
    await remove();
    expect(confirmRemoval).toHaveBeenCalledWith(
      'Remove cv.pdf from the proposal.',
    );
    expect(proposalProposalsDetachDocuments).not.toHaveBeenCalled();
  });

  it('removes it once the page confirms', async () => {
    const refetch = renderAttached(vi.fn().mockResolvedValue(true));
    await remove();
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(proposalProposalsDetachDocuments).toHaveBeenCalledTimes(1);
  });
});
