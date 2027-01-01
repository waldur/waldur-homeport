import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Field, Form } from 'react-final-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useModal } from 'waldur-ui';

import { UnsavedChangesGuard } from './UnsavedChangesGuard';

const release = vi.fn();
const block = vi.fn<(leave: () => Promise<boolean>) => () => void>(
  () => release,
);

const renderForm = () =>
  render(
    <Form
      onSubmit={() => undefined}
      initialValues={{ name: 'Saved' }}
      render={() => (
        <>
          <Field name="name" component="input" aria-label="Name" />
          <UnsavedChangesGuard block={block} />
        </>
      )}
    />,
  );

describe('UnsavedChangesGuard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('has the router ask while something is unsaved, and releases it after', async () => {
    renderForm();
    expect(block).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Name'), '!');
    expect(block).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Name'), '{backspace}');
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('answers the router with what the user chose', async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText('Name'), '!');
    const leave = block.mock.calls[0][0];

    vi.mocked(useModal().confirm).mockRejectedValueOnce(undefined);
    await expect(leave()).resolves.toBe(false);
    vi.mocked(useModal().confirm).mockResolvedValueOnce(undefined);
    await expect(leave()).resolves.toBe(true);
  });
});
