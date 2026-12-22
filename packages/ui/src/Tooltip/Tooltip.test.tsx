import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, expect, it } from 'vitest';

import { Tooltip } from './Tooltip';

const button = (
  <Tooltip label="Leave call">
    <button type="button">Leave</button>
  </Tooltip>
);

afterEach(() => {
  Reflect.deleteProperty(document, 'fullscreenElement');
});

it('opens on the page', async () => {
  render(button);
  await userEvent.hover(screen.getByRole('button'));
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Leave call');
});

it('opens in the window its trigger is in', async () => {
  const popup = document.createElement('iframe');
  document.body.append(popup);
  const body = popup.contentDocument!.body;
  render(createPortal(button, body));
  await userEvent.hover(within(body).getByRole('button'));
  expect(await within(body).findByRole('tooltip')).toBeInTheDocument();
  expect(screen.queryByRole('tooltip')).toBeNull();
  cleanup();
  popup.remove();
});

it('opens inside a fullscreen element, as nothing else is painted', async () => {
  render(<div data-testid="fullscreen">{button}</div>);
  const fullscreen = screen.getByTestId('fullscreen');
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    value: fullscreen,
  });
  await userEvent.hover(screen.getByRole('button'));
  expect(await within(fullscreen).findByRole('tooltip')).toBeInTheDocument();
});

// Menus and popovers are placed by the element they get through it.
it.each([
  ['a label', { label: 'Leave call' }],
  ['no label', { label: undefined }],
  ['a label on click', { label: 'Leave call', trigger: 'click' as const }],
])('gives its ref the trigger, with %s', (_, props) => {
  const ref = createRef<HTMLButtonElement>();
  const ui = () => (
    <Tooltip {...props} ref={ref}>
      <button type="button">Leave</button>
    </Tooltip>
  );
  const { rerender } = render(ui());
  expect(ref.current).toBe(screen.getByRole('button'));
  rerender(ui());
  expect(ref.current).toBe(screen.getByRole('button'));
});
