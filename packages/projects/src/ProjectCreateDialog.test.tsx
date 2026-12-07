import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  projectsChecklistTemplateRetrieve,
  projectsCreate,
  projectsList,
} from 'waldur-js-client';
import { ModalProvider } from 'waldur-ui';

import { ProjectCreateDialog } from './ProjectCreateDialog';

const customer = {
  uuid: 'c1',
  url: 'http://api/customers/c1/',
  name: 'Demo Organization',
  projects: [],
};

const renderDialog = (props = {}) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ModalProvider>
        <ProjectCreateDialog
          customer={customer}
          config={{
            FEATURES: { project: { show_description_in_create_dialog: true } },
            plugins: { WALDUR_CORE: {} },
          }}
          {...props}
        />
      </ModalProvider>
    </QueryClientProvider>,
  );
};

describe('ProjectCreateDialog', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('shows the fields its configuration turns on, and no others', async () => {
    renderDialog();
    expect(await screen.findByText('Project name')).toBeInTheDocument();
    expect(screen.getByText('Project description')).toBeInTheDocument();
    expect(screen.queryByText('Project slug')).not.toBeInTheDocument();
    expect(screen.queryByText('Project type')).not.toBeInTheDocument();
    expect(screen.queryByText('Project image')).not.toBeInTheDocument();
  });

  it('creates the project in the organisation and reports it', async () => {
    vi.mocked(projectsList).mockResolvedValue({ data: [] } as any);
    vi.mocked(projectsCreate).mockResolvedValue({
      data: { uuid: 'p1', url: 'http://api/projects/p1/' },
    } as any);
    const onCreated = vi.fn();
    renderDialog({ onCreated });
    const user = userEvent.setup();
    await user.type(
      await screen.findByPlaceholderText('e.g. Community Health Outreach'),
      'Beamline analysis',
    );
    await user.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(onCreated).toHaveBeenCalledWith(
        expect.objectContaining({ uuid: 'p1' }),
      ),
    );
    expect(vi.mocked(projectsCreate).mock.calls[0][0].body).toMatchObject({
      name: 'Beamline analysis',
      customer: customer.url,
    });
  });

  it('asks the organisation\u2019s checklist questions without a renderer of its own', async () => {
    vi.mocked(projectsList).mockResolvedValue({ data: [] } as any);
    vi.mocked(projectsChecklistTemplateRetrieve).mockResolvedValue({
      data: {
        questions: [
          {
            uuid: 'q1',
            description: 'What is the project for?',
            question_type: 'text_input',
            required: true,
          },
        ],
      },
    } as any);
    // A micro-app passes no renderQuestion: the shared question field
    // draws the checklist, as the portal's does.
    renderDialog({
      customer: { ...customer, project_metadata_checklist: 'checklist-1' },
    });
    const user = userEvent.setup();
    expect(await screen.findByText('Metadata')).toBeInTheDocument();
    await user.type(
      await screen.findByPlaceholderText('e.g. Community Health Outreach'),
      'Beamline analysis',
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(
      await screen.findByText('What is the project for?'),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Answer')).toBeInTheDocument();
  });
});
