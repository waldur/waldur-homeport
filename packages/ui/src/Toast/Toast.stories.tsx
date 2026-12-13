import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { expect, waitFor } from 'storybook/test';

import { Toast, ToastProvider, ToastViewport } from './Toast';

const VARIANTS = ['info', 'success', 'warning', 'error'] as const;

/**
 * Every story needs a live ToastProvider/Viewport: Toast.Root, .Close and
 * .Action all read Radix's toast context, which only a Provider ancestor
 * supplies — see src/store/notify.tsx and src/NotificationContainer.tsx in
 * waldur-homeport for the real callable-from-anywhere integration this
 * title's other ('Overlays/Toast') stories exercise; these render the
 * bare, statically-open component instead.
 */
const withToastProvider = (Story: () => ReactNode) => (
  <ToastProvider swipeDirection="right">
    <div className="relative flex max-w-[400px] flex-col gap-2.5">
      <Story />
    </div>
    <ToastViewport className="static w-auto max-w-none" />
  </ToastProvider>
);

const meta: Meta<typeof Toast> = {
  title: 'Overlays/Toast',
  component: Toast,
  decorators: [withToastProvider],
  parameters: {
    docs: {
      description: {
        component:
          "AlertItem in its floating form, mounted on Radix's Toast.Root for accessibility, auto-dismiss and swipe-to-dismiss.",
      },
    },
  },
  argTypes: {
    variant: { control: 'select', options: VARIANTS },
  },
  args: {
    open: true,
    onOpenChange: () => undefined,
    variant: 'info',
    title: 'Resources are activated on 12 Oct 2026',
  },
};
export default meta;

type Story = StoryObj<typeof Toast>;

/** The ✕ belongs in the top right corner, whatever the toast holds. */
const checkDismissCorner: Story['play'] = async ({ canvasElement }) => {
  const toasts = await waitFor(() => {
    const found = canvasElement.querySelectorAll('[data-slot="toast"]');
    expect(found.length).toBeGreaterThan(0);
    return [...found];
  });
  for (const toast of toasts) {
    const dismiss = toast.querySelector('button[aria-label="Dismiss"]');
    // Waits out the enter animation, which slides the toast in.
    await waitFor(() => {
      const box = toast.getBoundingClientRect();
      const button = dismiss.getBoundingClientRect();
      expect(button.top - box.top).toBeLessThanOrEqual(20);
      expect(box.right - button.right).toBeLessThanOrEqual(20);
    });
  }
};

export const Playground: Story = { play: checkDismissCorner };

export const VariantMatrix: Story = {
  render: () => (
    <>
      {VARIANTS.map((variant) => (
        <Toast
          key={variant}
          open
          onOpenChange={() => undefined}
          variant={variant}
          title={`${variant} toast`}
        />
      ))}
    </>
  ),
};

export const SupportingMessage: Story = {
  play: checkDismissCorner,
  args: {
    variant: 'success',
    title: "We've just released a new feature",
    message:
      "I've finished adding my notes. Happy for us to review whenever you're ready!",
  },
};

export const ActionButtons: Story = {
  play: checkDismissCorner,
  render: () => (
    <>
      <Toast
        open
        onOpenChange={() => undefined}
        variant="success"
        title="We've just released a new feature"
        message="I've finished adding my notes. Happy for us to review whenever you're ready!"
        actions={[{ label: 'Dismiss' }, { label: 'Reply', primary: true }]}
      />
      <Toast
        open
        onOpenChange={() => undefined}
        variant="error"
        title="Unable to update the resource."
        actions={[{ label: 'Retry', primary: true }]}
      />
    </>
  ),
};
