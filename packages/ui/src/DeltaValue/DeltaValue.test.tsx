import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ChangeValue, DeltaValue } from './DeltaValue';

const euro = (abs: number) => `€${abs.toFixed(2)}`;

describe('DeltaValue', () => {
  it('signs a rise with a plus, green by default', () => {
    render(<DeltaValue value={203} format={euro} />);
    const delta = screen.getByText('+€203.00');
    expect(delta).toHaveClass('text-success');
    expect(delta).toHaveAttribute('data-direction', 'up');
  });

  it('signs a fall with a real minus sign, red by default', () => {
    render(<DeltaValue value={-1202.64} format={euro} />);
    expect(screen.getByText('−€1202.64')).toHaveClass('text-danger');
  });

  it('turns the colours round when higher is worse', () => {
    render(
      <>
        <DeltaValue value={5} format={euro} invert />
        <DeltaValue value={-5} format={euro} invert />
      </>,
    );
    expect(screen.getByText('+€5.00')).toHaveClass('text-danger');
    expect(screen.getByText('−€5.00')).toHaveClass('text-success');
  });

  it('draws no change neutral and unsigned', () => {
    render(<DeltaValue value={0} format={euro} />);
    const delta = screen.getByText('€0.00');
    expect(delta).toHaveClass('text-tertiary');
    expect(delta).toHaveAttribute('data-direction', 'none');
  });

  it('draws a change that rounds to zero as no change', () => {
    render(
      <>
        <DeltaValue value={-0.004} format={euro} />
        <DeltaValue value={0.1 + 0.2 - 0.3} format={euro} as="badge" />
      </>,
    );
    const [text, badge] = screen.getAllByText('€0.00');
    expect(text).toHaveClass('text-tertiary');
    expect(text).toHaveAttribute('data-direction', 'none');
    expect(badge).toHaveAttribute('data-variant', 'neutral');
  });

  it('draws a badge', () => {
    render(
      <>
        <DeltaValue value={3} format={String} as="badge" />
        <DeltaValue value={-3} format={String} as="badge" invert />
        <DeltaValue value={0} format={String} as="badge" />
      </>,
    );
    expect(screen.getByText('+3')).toHaveAttribute('data-variant', 'success');
    expect(screen.getByText('−3')).toHaveAttribute('data-variant', 'success');
    expect(screen.getByText('0')).toHaveAttribute('data-variant', 'neutral');
  });

  it('draws nothing for NaN', () => {
    const { container } = render(<DeltaValue value={NaN} format={euro} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ChangeValue', () => {
  it('reads from, to and the delta, with the arrow in words', () => {
    const { container } = render(
      <ChangeValue
        from="€10.00"
        to="€20.00"
        arrowLabel="to"
        delta={<DeltaValue value={10} format={euro} invert />}
      />,
    );
    expect(container).toHaveTextContent('€10.00to€20.00+€10.00');
    expect(screen.getByText('to')).toHaveClass('sr-only');
    expect(screen.getByTestId('ArrowRightIcon')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
});
