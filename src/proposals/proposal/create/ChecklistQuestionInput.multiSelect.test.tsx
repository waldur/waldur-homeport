import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form, useFormState } from 'react-final-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ProposalComplianceStepExpanded } from './ProposalComplianceStepExpanded';

// A desktop browser. jsdom can create a TouchEvent, so react-select takes it
// for a touch device and blurs the input on every pick, which closes any
// menu: on a desktop it stays open. Set before react-select loads: it reads
// this once, for its defaults.
vi.hoisted(() => {
  const createEvent = document.createEvent.bind(document);
  document.createEvent = ((type: string) => {
    if (type === 'TouchEvent') throw new Error('Not a touch device');
    return createEvent(type);
  }) as typeof document.createEvent;
});

const FormValues = () => {
  const { values } = useFormState();
  return <span data-testid="values" data-values={JSON.stringify(values)} />;
};

const formValues = () =>
  JSON.parse(screen.getByTestId('values').getAttribute('data-values'));

const renderQuestion = (initialValues = {}) => {
  vi.mocked(sdk.proposalProposalsChecklistRetrieve).mockResolvedValue({
    data: {
      questions: [
        {
          uuid: 'q1',
          description: 'Question',
          question_type: 'multi_select',
          required: false,
          dependencies_info: null,
          question_options: [
            { uuid: 'o1', label: 'First' },
            { uuid: 'o2', label: 'Second' },
          ],
          children: [],
        },
      ],
    },
  } as any);
  return renderWithProviders(
    <Form
      onSubmit={vi.fn()}
      initialValues={initialValues}
      render={({ values }) => (
        <>
          <ProposalComplianceStepExpanded
            id="step-compliance"
            params={{ proposal: { uuid: 'p1' }, values, isOpen: true }}
          />
          <FormValues />
        </>
      )}
    />,
  );
};

const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('combobox'));
  expect(await screen.findByRole('listbox')).toBeInTheDocument();
};

describe('a multi-select question on the proposal form', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps its menu open for several picks', async () => {
    const user = userEvent.setup();
    renderQuestion();
    await openMenu(user);
    // From the keyboard: a click on the portalled option takes the focus
    // off the input under jsdom, which closes any menu.
    await user.keyboard('{Enter}');

    expect(formValues().compliance_q1).toEqual(['o1']);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{ArrowDown}{Enter}');

    expect(formValues().compliance_q1).toEqual(['o1', 'o2']);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveFocus();
  });

  it('closes its menu when the page scrolls', async () => {
    const user = userEvent.setup();
    renderQuestion();
    await openMenu(user);
    fireEvent.scroll(document);

    await waitFor(() =>
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument(),
    );
  });

  it('keeps its menu open while its own list scrolls', async () => {
    const user = userEvent.setup();
    renderQuestion();
    await openMenu(user);
    fireEvent.scroll(screen.getByRole('listbox'));

    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });
});
