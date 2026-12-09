import { FC, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton } from 'waldur-ui';

import { getElementLabel, getStableSelector } from './selector';
import { FeedbackElement } from './types';

const PICKER_ATTRIBUTE = 'data-feedback-picker';

interface ElementPickerProps {
  /** The page's breadcrumb trail, stored with the pick. */
  page?: string;
  onPick: (element: FeedbackElement) => void;
  onCancel: () => void;
}

/**
 * Outlines the element under the pointer and reports the one clicked. The
 * press is swallowed, so picking a button or menu does not open it.
 */
export const ElementPicker: FC<ElementPickerProps> = ({
  page,
  onPick,
  onCancel,
}) => {
  const [box, setBox] = useState<DOMRect>();

  useEffect(() => {
    const target = (event: Event) => {
      const element = event.target as Element;
      return element.closest(`[${PICKER_ATTRIBUTE}]`) ? null : element;
    };
    const onMove = (event: MouseEvent) => {
      const element = target(event);
      setBox(element?.getBoundingClientRect());
    };
    const onClick = (event: MouseEvent) => {
      const element = target(event);
      if (!element) return;
      event.preventDefault();
      event.stopPropagation();
      const rect = element.getBoundingClientRect();
      onPick({
        selector: getStableSelector(element),
        label: getElementLabel(element),
        page,
        box: {
          x: Math.round(rect.x + window.scrollX),
          y: Math.round(rect.y + window.scrollY),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        },
      });
    };
    // Menus and selects open on press; a dialog underneath closes on one.
    const swallow = (event: Event) => {
      event.stopPropagation();
      if (target(event)) event.preventDefault();
    };
    const pressEvents = ['pointerdown', 'mousedown', 'mouseup', 'touchstart'];
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCancel();
      }
    };
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    // Before a dialog underneath takes Esc.
    window.addEventListener('keydown', onKey, true);
    pressEvents.forEach((name) =>
      document.addEventListener(name, swallow, true),
    );
    const previousCursor = document.body.style.cursor;
    document.body.style.cursor = 'crosshair';
    return () => {
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey, true);
      pressEvents.forEach((name) =>
        document.removeEventListener(name, swallow, true),
      );
      document.body.style.cursor = previousCursor;
    };
  }, [onPick, onCancel]);

  return createPortal(
    <>
      {box && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-modal rounded-sm outline-2 outline-offset-2 outline-brand bg-brand-subtle/40 transition-all duration-75"
          style={{
            top: box.top,
            left: box.left,
            width: box.width,
            height: box.height,
          }}
        />
      )}
      <div
        {...{ [PICKER_ATTRIBUTE]: '' }}
        role="dialog"
        aria-label={translate('Point at an element')}
        className="pointer-events-auto fixed top-4 left-1/2 -translate-x-1/2 z-modal flex items-center gap-4 rounded-lg border border-secondary bg-primary px-4 py-3 shadow-lg"
      >
        <span className="text-sm text-secondary">
          {translate(
            'Click the part of the page you mean. Press Esc to cancel.',
          )}
        </span>
        <BaseButton
          variant="tertiary"
          size="sm"
          label={translate('Cancel')}
          onClick={onCancel}
          autoFocus
        />
      </div>
    </>,
    document.body,
  );
};
