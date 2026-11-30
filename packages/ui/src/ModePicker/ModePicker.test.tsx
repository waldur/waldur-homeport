import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ModalShell } from '../Dialog/Modal';

import {
  ModeOption,
  ModeOptionCard,
  ModeOptionGroup,
  ModePickerDialog,
} from './ModePicker';

const options: ModeOption[] = [
  { key: 'cost', title: 'Cut cost', description: 'Spend less each month.' },
  { key: 'resilience', title: 'Resilience', description: 'Survive a loss.' },
];

describe('ModeOptionCard', () => {
  it('is a toggle button that reports its key', async () => {
    const onSelect = vi.fn();
    render(<ModeOptionCard option={options[0]} selected onSelect={onSelect} />);
    const card = screen.getByRole('button', { name: /Cut cost/ });

    expect(card).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(card);
    expect(onSelect).toHaveBeenCalledWith('cost');
  });

  it('is dense by default and roomier at size md', () => {
    const { rerender } = render(
      <ModeOptionCard
        option={options[0]}
        selected={false}
        onSelect={vi.fn()}
      />,
    );
    const card = screen.getByRole('button');
    expect(card).toHaveClass('gap-2.5', 'p-3');

    rerender(
      <ModeOptionCard
        option={options[0]}
        selected={false}
        onSelect={vi.fn()}
        size="md"
      />,
    );
    expect(card).toHaveClass('gap-3', 'p-4');
    expect(card).not.toHaveClass('p-3');
  });
});

describe('ModeOptionGroup', () => {
  it('presses only the option matching value, in a named group', async () => {
    const onSelect = vi.fn();
    render(
      <ModeOptionGroup
        options={options}
        value="resilience"
        onSelect={onSelect}
        ariaLabel="Goal"
        optionTestId={(key) => `goal-${key}`}
      />,
    );

    expect(screen.getByRole('group', { name: 'Goal' })).toBeInTheDocument();
    expect(screen.getByTestId('goal-cost')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByTestId('goal-resilience')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: /Cut cost/ }));
    expect(onSelect).toHaveBeenCalledWith('cost');
  });

  it('lays out two columns by default and one on request', () => {
    const { rerender } = render(
      <ModeOptionGroup options={options} onSelect={vi.fn()} ariaLabel="Goal" />,
    );
    const group = screen.getByRole('group');
    expect(group).toHaveClass('sm:grid-cols-2');

    rerender(
      <ModeOptionGroup
        options={options}
        onSelect={vi.fn()}
        ariaLabel="Goal"
        columns={1}
      />,
    );
    expect(group).not.toHaveClass('sm:grid-cols-2');
  });
});

describe('ModePickerDialog', () => {
  it('applies the picked mode and closes', async () => {
    const onSelect = vi.fn();
    const onHide = vi.fn();
    render(
      <ModalShell open onHide={onHide} title="Choose your workspace">
        <ModePickerDialog
          resolve={{
            title: 'Choose your workspace',
            modes: options,
            value: 'cost',
            onSelect,
          }}
        />
      </ModalShell>,
    );

    await userEvent.click(screen.getByRole('button', { name: /Resilience/ }));

    expect(onSelect).toHaveBeenCalledWith('resilience');
    expect(onHide).toHaveBeenCalled();
  });
});
