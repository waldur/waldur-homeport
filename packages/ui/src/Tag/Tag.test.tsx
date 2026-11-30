import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Popover, PopoverContent, PopoverTrigger } from '../Popover';

import { Tag } from './Tag';

describe('Tag', () => {
  it('renders children correctly', () => {
    render(<Tag>Test Tag</Tag>);

    expect(screen.getByText('Test Tag')).toBeInTheDocument();
  });

  it('marks the tag with its data-slot', () => {
    render(<Tag>Test Tag</Tag>);

    const tagElement = screen.getByText('Test Tag');
    expect(tagElement).toHaveAttribute('data-slot', 'tag');
  });

  it('marks the size when the size prop is provided', () => {
    render(<Tag size="sm">Small Tag</Tag>);

    const tagElement = screen.getByText('Small Tag');
    expect(tagElement).toHaveAttribute('data-size', 'sm');
  });

  it('marks the lg size', () => {
    render(<Tag size="lg">Large Tag</Tag>);

    const tagElement = screen.getByText('Large Tag');
    expect(tagElement).toHaveAttribute('data-size', 'lg');
  });

  it('applies custom className', () => {
    render(<Tag className="custom-class">Custom Tag</Tag>);

    const tagElement = screen.getByText('Custom Tag');
    expect(tagElement).toHaveClass('custom-class');
  });

  it('renders clear button when onClear is provided', () => {
    render(<Tag onClear={vi.fn()}>Clearable Tag</Tag>);

    const clearButton = screen.getByRole('button');
    expect(clearButton).toBeInTheDocument();
  });

  it('calls onClear when clear button is clicked', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(<Tag onClear={onClear}>Clearable Tag</Tag>);

    const clearButton = screen.getByRole('button');
    await user.click(clearButton);

    expect(onClear).toHaveBeenCalled();
  });

  it('names the clear button after a text tag', () => {
    render(<Tag onClear={vi.fn()}>Finland</Tag>);

    expect(
      screen.getByRole('button', { name: 'Remove Finland' }),
    ).toBeInTheDocument();
  });

  it('takes an explicit clear label for rich content', () => {
    render(
      <Tag onClear={vi.fn()} clearLabel="Remove report.pdf">
        <span>icon</span>report.pdf
      </Tag>,
    );

    expect(
      screen.getByRole('button', { name: 'Remove report.pdf' }),
    ).toBeInTheDocument();
  });

  it('falls back to "Remove" for rich content without a label', () => {
    render(
      <Tag onClear={vi.fn()}>
        <b>Bold</b>
      </Tag>,
    );

    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
  });

  it('does not render clear button when onClear is not provided', () => {
    render(<Tag>No Clear Tag</Tag>);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('activates a clickable tag from the keyboard, after the caller key handler', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const onKeyDown = vi.fn();
    render(
      <Tag onClick={onClick} onKeyDown={onKeyDown}>
        Open
      </Tag>,
    );
    const tag = screen.getByRole('button', { name: 'Open' });
    tag.focus();
    await user.keyboard('{ArrowRight}');
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onKeyDown).toHaveBeenCalledTimes(2);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('lets the caller handler cancel activation, and keeps its role and tabIndex', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Tag
        onClick={onClick}
        onKeyDown={(e) => e.preventDefault()}
        role="option"
        tabIndex={-1}
      >
        Item
      </Tag>,
    );
    const tag = screen.getByRole('option', { name: 'Item' });
    expect(tag).toHaveAttribute('tabindex', '-1');
    tag.focus();
    await user.keyboard('{Enter}');
    expect(onClick).not.toHaveBeenCalled();
  });

  it('forwards ref to the span element', () => {
    const ref = createRef<HTMLSpanElement>();
    render(<Tag ref={ref}>Ref Tag</Tag>);

    expect(ref.current).toBeInstanceOf(HTMLSpanElement);
    expect(ref.current?.textContent).toContain('Ref Tag');
  });

  it('ref element has the slot, size and custom class', () => {
    const ref = createRef<HTMLSpanElement>();
    render(
      <Tag ref={ref} size="sm" className="extra">
        Ref Tag
      </Tag>,
    );

    expect(ref.current).toHaveAttribute('data-slot', 'tag');
    expect(ref.current).toHaveAttribute('data-size', 'sm');
    expect(ref.current).toHaveClass('extra');
  });

  describe('as="button"', () => {
    it('renders a native button with the tag look', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      const ref = createRef<HTMLElement>();
      render(
        <Tag as="button" ref={ref} size="sm" onClick={onClick}>
          +3
        </Tag>,
      );

      const button = screen.getByRole('button', { name: '+3' });
      expect(button.tagName).toBe('BUTTON');
      expect(button).toHaveAttribute('type', 'button');
      expect(button).toHaveAttribute('data-slot', 'tag');
      expect(button).toHaveAttribute('data-size', 'sm');
      expect(button).not.toHaveAttribute('role');
      expect(button).not.toHaveAttribute('tabindex');
      expect(ref.current).toBe(button);

      await user.click(button);
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('can be disabled', () => {
      render(
        <Tag as="button" disabled>
          +3
        </Tag>,
      );

      expect(screen.getByRole('button', { name: '+3' })).toBeDisabled();
    });

    it('opens a Popover as its asChild trigger', async () => {
      const user = userEvent.setup();
      render(
        <Popover>
          <PopoverTrigger asChild>
            <Tag as="button" aria-label="3 more infosystems">
              +3
            </Tag>
          </PopoverTrigger>
          <PopoverContent>Billing, Payroll, Archive</PopoverContent>
        </Popover>,
      );

      const trigger = screen.getByRole('button', {
        name: '3 more infosystems',
      });
      expect(trigger).toHaveAttribute('aria-expanded', 'false');

      await user.click(trigger);

      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText('Billing, Payroll, Archive')).toBeInTheDocument();
    });
  });
});
