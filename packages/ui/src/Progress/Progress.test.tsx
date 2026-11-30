import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { getDateLocale } from 'waldur-i18n-runtime';

import { Progress, progressPercent } from './Progress';

describe('progressPercent', () => {
  it.each([
    [50, 100, 50],
    [1, 4, 25],
    [150, 100, 100],
    [-5, 100, 0],
    [NaN, 100, 0],
    [0, 0, 0],
    [5, 0, 0],
    [5, -1, 0],
  ])('value %s of max %s is %s%%', (value, max, expected) => {
    expect(progressPercent(value, max)).toBe(expected);
  });
});

describe('Progress', () => {
  it('names the progressbar and reports its value', () => {
    render(<Progress value={40} label="CPU cores" />);
    const bar = screen.getByRole('progressbar', { name: 'CPU cores' });
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
  });

  it('reports 0 for a 0/0 quota instead of NaN', () => {
    render(<Progress value={0} max={0} label="Tokens" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '0',
    );
  });

  it('keeps the track when the fill is empty', () => {
    render(<Progress value={0} label="Empty" />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByTestId('progress-segment')).not.toBeInTheDocument();
  });

  it('sizes the fill against max', () => {
    render(<Progress value={1} max={4} />);
    expect(screen.getByTestId('progress-segment')).toHaveStyle({
      width: '25%',
    });
  });

  it('stacks segments and never exceeds the track', () => {
    render(
      <Progress
        label="Stack"
        segments={[
          { value: 60, variant: 'success', label: 'Normal' },
          { value: 30, variant: 'warning' },
          { value: 30, variant: 'danger' },
        ]}
      />,
    );
    const fills = screen.getAllByTestId('progress-segment');
    expect(fills.map((fill) => fill.style.width)).toEqual([
      '60%',
      '30%',
      '10%',
    ]);
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
    expect(screen.getByText('Normal')).toBeInTheDocument();
  });

  it('omits aria-valuenow when indeterminate', () => {
    render(<Progress indeterminate label="Loading" />);
    expect(screen.getByRole('progressbar')).not.toHaveAttribute(
      'aria-valuenow',
    );
    expect(screen.getByTestId('progress-indeterminate')).toBeInTheDocument();
  });

  it('sets the size and forwards the ref', () => {
    const ref = createRef<HTMLDivElement>();
    render(<Progress ref={ref} value={10} size="xs" className="mt-1.5" />);
    expect(ref.current).toHaveAttribute('data-size', 'xs');
    expect(ref.current).toHaveClass('mt-1.5');
  });

  describe('showValue and caption', () => {
    it('renders only the bar without them, as before', () => {
      render(<Progress value={42} label="Copy" className="flex-1" />);
      expect(screen.getByRole('progressbar')).toHaveClass('flex-1');
      expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    });

    it('prints the share inline after the bar', () => {
      const ref = createRef<HTMLDivElement>();
      render(
        <Progress
          ref={ref}
          value={42}
          label="Copy"
          showValue="inline"
          className="max-w-105"
          data-testid="bar"
        />,
      );
      const bar = screen.getByRole('progressbar', { name: 'Copy' });
      expect(ref.current).toBe(bar);
      expect(screen.getByTestId('bar')).toBe(bar);
      // The bar fills the row beside the value; the wrapper takes className.
      expect(bar).toHaveClass('flex-1');
      expect(bar).not.toHaveClass('max-w-105');
      // eslint-disable-next-line testing-library/no-node-access -- the wrapper has no role to find it by
      expect(bar.parentElement.parentElement).toHaveClass('max-w-105');
      const value = screen.getByText('42%');
      expect(value).toHaveAttribute('data-slot', 'progress-value');
      // The bar announces the value already.
      expect(value).toHaveAttribute('aria-hidden', 'true');
    });

    it('prints the share below the bar, right-aligned', () => {
      render(<Progress value={1} max={4} showValue="below" />);
      expect(screen.getByText('25%')).toHaveClass('mt-1.5', 'text-end');
    });

    it('formats the share in the UI locale, or through formatValue', () => {
      const { rerender } = render(<Progress value={66.6} showValue="inline" />);
      expect(
        screen.getByText(
          new Intl.NumberFormat(getDateLocale(), {
            style: 'percent',
            maximumFractionDigits: 0,
          }).format(0.666),
        ),
      ).toHaveAttribute('data-slot', 'progress-value');

      rerender(
        <Progress
          value={66.6}
          showValue="inline"
          formatValue={(percent) => `${percent.toFixed(1)} pct`}
        />,
      );
      expect(screen.getByText('66.6 pct')).toBeInTheDocument();
    });

    it('prints no value while indeterminate, but keeps the caption', () => {
      render(<Progress indeterminate showValue="inline" caption="Waiting" />);
      expect(screen.queryByText(/%/)).not.toBeInTheDocument();
      expect(screen.getByText('Waiting')).toHaveAttribute(
        'data-slot',
        'progress-caption',
      );
    });
  });
});
