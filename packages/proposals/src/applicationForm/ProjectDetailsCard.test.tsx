import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComponentProps } from 'react';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { ProjectDetailsCard } from './ProjectDetailsCard';

// The upload block talks to the API and the dropzone; the counter does not.
vi.mock('./UploadDocumentationFiles', () => ({
  UploadDocumentationFiles: () => null,
}));

const fieldConfig = {
  field_project_summary: 'required',
  field_description: 'optional',
  field_science_fields: 'hidden',
  field_supporting_documentation: 'hidden',
};

const renderStep = ({
  proposal = {},
  values = {},
  config = {},
  ...props
}: { proposal?: any; values?: any; config?: any } & Partial<
  ComponentProps<typeof ProjectDetailsCard>
> = {}) =>
  renderWithProviders(
    <Form onSubmit={() => undefined} initialValues={values}>
      {() => (
        <ProjectDetailsCard
          {...props}
          id="project-details"
          isOpen
          isCompleted={false}
          proposal={proposal}
          values={values}
          scienceDomainsEnabled={false}
          call={{ proposal_field_config: { ...fieldConfig, ...config } } as any}
        />
      )}
    </Form>,
  );

describe('ProjectDetailsCard', () => {
  it.each([
    ['Name', 150, true],
    ['Summary', 1000, false],
    ['Description', 4096, false],
  ])(
    'limits %s to the backend length and shows it up front',
    (label, max, cutsInput) => {
      renderStep();
      const control = screen.getByRole('textbox', { name: label });
      // The textareas refuse an overlong value through their validator
      // rather than cutting a paste at the native maxlength.
      if (cutsInput) {
        expect(control).toHaveAttribute('maxLength', String(max));
      } else {
        expect(control).not.toHaveAttribute('maxLength');
      }
      expect(control).toHaveAccessibleDescription(
        `0 of ${max} characters used`,
      );
      expect(screen.getByText(`0 / ${max}`)).toBeInTheDocument();
    },
  );

  it('counts a document already on the proposal as filled', () => {
    // Save as draft uploads the files and clears them from the form; the
    // step must still count them, or it can never reach its total.
    renderStep({
      config: { field_supporting_documentation: 'required' },
      values: { name: 'P' },
      proposal: {
        supporting_documentation: [
          { uuid: 'd1', file_name: 'cv.pdf', file_size: 1 },
        ],
      },
    });
    expect(screen.getByText('2/4 fields filled')).toBeInTheDocument();
  });

  it('does not count documents the proposal no longer has', () => {
    renderStep({
      config: { field_supporting_documentation: 'required' },
      values: { name: 'P' },
      proposal: { supporting_documentation: [] },
    });
    expect(screen.getByText('1/4 fields filled')).toBeInTheDocument();
  });

  it('lets every field be tried without a proposal', () => {
    renderStep({
      proposal: null,
      config: { field_supporting_documentation: 'optional' },
    });
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeEnabled();
    expect(screen.getByText(/Click to upload/)).toBeInTheDocument();
    expect(screen.queryByTestId('resubmission-field')).toBeNull();
  });

  it('locks the fields and hides the upload of a submitted proposal', () => {
    renderStep({
      proposal: { state: 'in_review' },
      config: { field_supporting_documentation: 'optional' },
    });
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeDisabled();
    expect(screen.queryByText(/Click to upload/)).toBeNull();
  });

  it('names the project as the reader knows it, with what follows a field', () => {
    renderStep({
      isOwnProject: false,
      renderAfter: (field) => <p>After {field}</p>,
    });
    expect(
      screen.getByText('Basic information about the research project.'),
    ).toBeInTheDocument();
    expect(screen.getByText('After name')).toBeInTheDocument();
  });

  describe('contact emails', () => {
    it('are not asked unless the call asks for them', () => {
      renderStep();
      expect(
        screen.queryByRole('textbox', { name: 'Contact emails' }),
      ).not.toBeInTheDocument();
      // Name and summary; the description is optional but counted.
      expect(screen.getByText('0/3 fields filled')).toBeInTheDocument();
    });

    it('are asked, counted and checked where the call asks for them', async () => {
      const user = userEvent.setup();
      renderStep({
        config: { field_contact_emails: 'required' },
        proposal: { state: 'draft' },
      });
      const control = screen.getByRole('textbox', { name: /Contact emails/ });
      expect(control).toBeEnabled();
      expect(control).not.toHaveAttribute('maxLength');
      expect(screen.getByText('0/4 fields filled')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Comma-separated addresses that receive a copy of every mail sent to the applicant about this proposal.',
        ),
      ).toBeInTheDocument();

      await user.type(control, 'pi@example.org, not-an-address');
      await user.tab();
      expect(
        await screen.findByText('Invalid email: not-an-address'),
      ).toBeInTheDocument();
    });

    it('refuse a list too long rather than cutting it short', async () => {
      const user = userEvent.setup();
      renderStep({
        config: { field_contact_emails: 'optional' },
        proposal: { state: 'draft' },
      });
      const control = screen.getByRole('textbox', { name: 'Contact emails' });
      const list = Array.from(
        { length: 40 },
        (_, index) => `pi${index}@example.org`,
      ).join(', ');
      await user.click(control);
      await user.paste(list);
      await user.tab();
      expect(control).toHaveValue(list);
      expect(
        await screen.findByText('Must be 640 characters or less.'),
      ).toBeInTheDocument();
    });

    it('are locked once submitted, unless a request for changes unlocks them', () => {
      const submitted = {
        state: 'in_review',
        open_change_requests: [
          {
            uuid: 'r1',
            step_uuid: 's1',
            unlocked_parts: ['field:project_summary'],
          },
        ],
      };
      const { unmount } = renderStep({
        config: { field_contact_emails: 'optional' },
        proposal: submitted,
      });
      expect(
        screen.getByRole('textbox', { name: 'Contact emails' }),
      ).toBeDisabled();
      unmount();

      renderStep({
        config: { field_contact_emails: 'optional' },
        proposal: {
          ...submitted,
          open_change_requests: [
            {
              ...submitted.open_change_requests[0],
              unlocked_parts: ['field:contact_emails'],
            },
          ],
        },
      });
      expect(
        screen.getByRole('textbox', { name: 'Contact emails' }),
      ).toBeEnabled();
    });
  });
});
