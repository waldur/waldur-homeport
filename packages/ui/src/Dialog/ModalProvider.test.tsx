import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.unmock('./modalContext');

import { ModalService, useModal } from './modalContext';
import { ModalProvider } from './ModalProvider';
import { ModalRoot } from './ModalRoot';

const AppDialog = () => <p>App dialog</p>;
const WidgetDialog = () => <p>Widget dialog</p>;

let openWidgetDialog: ReturnType<typeof useModal>['openDialog'];
const Widget = () => {
  openWidgetDialog = useModal().openDialog;
  return null;
};

const App = ({ widget }: { widget: boolean }) => (
  <ModalProvider>
    <ModalRoot />
    {widget && (
      <ModalProvider isolated>
        <Widget />
        <ModalRoot />
      </ModalProvider>
    )}
  </ModalProvider>
);

describe('ModalProvider isolated', () => {
  it('opens its dialog over the app dialog', () => {
    render(<App widget />);
    act(() => ModalService.open(AppDialog));
    act(() => openWidgetDialog(WidgetDialog));
    expect(screen.getByText('App dialog')).toBeInTheDocument();
    expect(screen.getByText('Widget dialog')).toBeInTheDocument();
  });

  it('leaves ModalService to the app when it mounts and unmounts', () => {
    const { rerender } = render(<App widget={false} />);
    rerender(<App widget />);
    rerender(<App widget={false} />);
    act(() => ModalService.open(AppDialog));
    expect(screen.getByText('App dialog')).toBeInTheDocument();
  });
});
