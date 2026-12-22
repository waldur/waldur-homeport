import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkflowCheckFinding } from 'waldur-js-client';

import { FindingActions } from './WorkflowCheckPanel';

// The menu's items inline: each a button, its tooltip beside it.
vi.mock('@/table/ActionsDropdown', () => ({
  ActionsDropdown: ({ children }) => <div>{children}</div>,
}));
vi.mock('@/resource/actions/ActionItem', () => ({
  ActionItem: ({ title, action, disabled, tooltip }) => (
    <>
      <button onClick={action} disabled={disabled}>
        {title}
      </button>
      {tooltip && <span>{tooltip}</span>}
    </>
  ),
}));

const formFinding = {
  code: 'form_file_any_type',
  title: 'File question accepts any file',
  severity: 'warning',
  step: null,
  step_name: null,
  field: null,
  message: 'The question accepts any file.',
  because: [],
  form: 'Ethics',
  form_uuid: 'form-1',
  question: 'Upload approval',
  question_uuid: 'question-1',
} as WorkflowCheckFinding;

describe('FindingActions of a form finding', () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens the call's Form checks in Call designer", async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    render(
      <FindingActions
        finding={formFinding}
        formChecksHref="/call-designer/checks/?call=c1"
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Open in Call designer' }),
    );
    expect(assign).toHaveBeenCalledWith('/call-designer/checks/?call=c1');
  });

  it('says why when the forms cannot be changed there', () => {
    render(
      <FindingActions
        finding={formFinding}
        formChecksHref={null}
        formChecksUnavailableReason="Only those who may change the call change its forms."
      />,
    );
    expect(
      (
        screen.getByRole('button', {
          name: 'Open in Call designer',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      screen.getByText('Only those who may change the call change its forms.'),
    ).toBeTruthy();
  });

  it('says the app is not offered, without another reason', () => {
    render(<FindingActions finding={formFinding} formChecksHref={null} />);
    expect(screen.getByText(/it is not offered to you/)).toBeTruthy();
  });
});
