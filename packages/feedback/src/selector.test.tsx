import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { getElementLabel, getStableSelector } from './selector';

describe('getStableSelector', () => {
  it('prefers a test id on the element itself', () => {
    render(
      <div>
        <button data-testid="add-to-cart">Add</button>
      </div>,
    );
    expect(getStableSelector(screen.getByText('Add'))).toBe(
      '[data-testid="add-to-cart"]',
    );
  });

  it('uses a stable id', () => {
    render(<section id="pricing">Plans</section>);
    expect(getStableSelector(screen.getByText('Plans'))).toBe('#pricing');
  });

  it('skips generated ids', () => {
    render(
      <div>
        <span id="radix-:r1:">One</span>
        <span>Two</span>
      </div>,
    );
    expect(getStableSelector(screen.getByText('One'))).not.toContain('radix');
  });

  it('uses the role and accessible name', () => {
    render(
      <div>
        <button aria-label="Close">x</button>
        <button>Open</button>
      </div>,
    );
    expect(getStableSelector(screen.getByText('x'))).toBe(
      'button[aria-label="Close"]',
    );
  });

  it('builds a structural path that finds the same element again', () => {
    const { container } = render(
      <main>
        <ul>
          <li>a</li>
          <li>
            <span>b</span>
          </li>
        </ul>
        <ul>
          <li>
            <span>c</span>
          </li>
        </ul>
      </main>,
    );
    const target = screen.getByText('c');
    const selector = getStableSelector(target);
    // The selector is what staff run against the page, so run it here too.
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.querySelectorAll(selector)).toHaveLength(1);
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.querySelector(selector)).toBe(target);
  });

  it('names the page itself when the body is picked', () => {
    expect(getStableSelector(document.body)).toBe('body');
  });
});

describe('getElementLabel', () => {
  it('names a button by its words and kind', () => {
    render(<button>Save changes</button>);
    expect(getElementLabel(screen.getByText('Save changes'))).toBe(
      '“Save changes” button',
    );
  });

  it('names a section by its heading, not all its text', () => {
    render(
      <section data-testid="card">
        <h3>API token</h3>
        <p>Token lifetime</p>
      </section>,
    );
    expect(getElementLabel(screen.getByTestId('card'))).toBe(
      '“API token” section',
    );
  });

  it('never puts a masked value in the label', () => {
    render(
      <button>
        Copy <span data-feedback-mask="">s3cr3t-token</span>
      </button>,
    );
    const label = getElementLabel(screen.getByText('s3cr3t-token'));
    expect(label).not.toContain('s3cr3t');
    expect(getElementLabel(screen.getByRole('button', { name: /Copy/ }))).toBe(
      '“Copy” button',
    );
  });

  it('names a field by its label, never by what was typed in it', () => {
    render(
      <label>
        Notes
        <textarea defaultValue="my private note" />
      </label>,
    );
    const label = getElementLabel(screen.getByRole('textbox'));
    expect(label).toBe('“Notes” field');
    expect(getElementLabel(screen.getByText(/Notes/))).not.toContain('private');
  });

  it('names a select by its label, not by all its options', () => {
    render(
      <>
        <label htmlFor="region">Region</label>
        <select id="region">
          <option>Tallinn</option>
          <option>Tartu</option>
        </select>
      </>,
    );
    expect(getElementLabel(screen.getByRole('combobox'))).toBe(
      '“Region” field',
    );
  });
});
