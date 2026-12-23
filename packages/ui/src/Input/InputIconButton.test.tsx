import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { InputIconButton } from './InputIconButton';

describe('InputIconButton', () => {
  it('draws a focus ring, not only a colour change', () => {
    render(<InputIconButton aria-label="Clear" className="p-0" />);
    const button = screen.getByRole('button', { name: 'Clear' });
    expect(button).toHaveClass(
      'focus-visible:outline-2',
      'focus-visible:outline-[var(--focus-ring-color)]',
    );
    expect(button).not.toHaveClass('focus-visible:outline-none');
  });
});
