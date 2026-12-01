import '@testing-library/jest-dom';
import { InfoIcon } from '@phosphor-icons/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ExplainerButton } from './ExplainerButton';

describe('ExplainerButton', () => {
  it('is a button named by its label that calls onClick', async () => {
    const onClick = vi.fn();
    render(<ExplainerButton label="How it works" onClick={onClick} />);

    await userEvent.click(screen.getByRole('button', { name: 'How it works' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('draws a question mark by default', () => {
    render(<ExplainerButton label="How it works" onClick={vi.fn()} />);
    expect(screen.getByTestId('QuestionIcon')).toBeInTheDocument();
  });

  it('draws no icon as a link unless one is passed', () => {
    const { rerender } = render(
      <ExplainerButton
        variant="link"
        label="How is this calculated?"
        onClick={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('QuestionIcon')).not.toBeInTheDocument();

    rerender(
      <ExplainerButton
        variant="link"
        label="How is this calculated?"
        icon={<InfoIcon weight="bold" />}
        onClick={vi.fn()}
      />,
    );
    expect(screen.getByTestId('InfoIcon')).toBeInTheDocument();
  });

  it('passes data attributes through', () => {
    render(
      <ExplainerButton
        label="How it works"
        onClick={vi.fn()}
        data-testid="how-it-works"
      />,
    );
    expect(screen.getByTestId('how-it-works')).toHaveAttribute(
      'data-slot',
      'explainer-button',
    );
  });
});
