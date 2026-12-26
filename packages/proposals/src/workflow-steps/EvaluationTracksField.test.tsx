import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import arrayMutators from 'final-form-arrays';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { EvaluationTracksField } from './EvaluationTracksField';

const render = (tracks: any[]) => {
  const onSubmit = vi.fn();
  renderWithProviders(
    <Form
      onSubmit={onSubmit}
      mutators={{ ...arrayMutators }}
      initialValues={{ tracks }}
      render={({ handleSubmit }) => (
        <form onSubmit={handleSubmit}>
          <EvaluationTracksField name="tracks" />
          <button type="submit">Save</button>
        </form>
      )}
    />,
  );
  return onSubmit;
};

describe('EvaluationTracksField', () => {
  it('adds a first track as the default', async () => {
    const onSubmit = render([]);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add track' }));
    await user.type(screen.getByRole('textbox'), 'Standard');
    await user.click(screen.getByText('Save'));
    expect(onSubmit.mock.calls[0][0].tracks).toEqual([
      { name: 'Standard', is_default: true },
    ]);
  });

  it('gives a track a priority', async () => {
    const onSubmit = render([{ key: 'eu', name: 'EU', is_default: true }]);
    const user = userEvent.setup();
    await user.type(
      screen.getByRole('spinbutton', { name: 'Priority of EU' }),
      '1',
    );
    await user.click(screen.getByText('Save'));
    expect(Number(onSubmit.mock.calls[0][0].tracks[0].priority)).toBe(1);
  });

  it('keeps one default and the keys of saved tracks', async () => {
    const onSubmit = render([
      { key: 'a', name: 'A', is_default: true },
      { key: 'b', name: 'B', is_default: false },
    ]);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('radio', { name: 'B is the default track' }),
    );
    await user.click(screen.getByText('Save'));
    expect(onSubmit.mock.calls[0][0].tracks).toEqual([
      { key: 'a', name: 'A', is_default: false },
      { key: 'b', name: 'B', is_default: true },
    ]);
  });
});
