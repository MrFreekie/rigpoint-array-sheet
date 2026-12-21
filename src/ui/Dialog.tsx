import { useEffect, useId, useRef, type ReactNode } from 'react';

/** The element that is on screen and can take focus, or null. A button in a closed menu is on the page but not on screen. */
function usable(el: Element | null): el is HTMLElement {
  return el instanceof HTMLElement && el.isConnected && el.getClientRects().length > 0;
}

/**
 * The button last clicked or pressed. Some browsers, Safari on a phone among them, do not focus a button that is tapped, so the focused
 * element is the page and not the button that opened the dialog. The click is seen before the dialog is made, so this names it.
 */
let lastButton: Element | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => (lastButton = e.target instanceof Element ? e.target.closest('button') : null), true);
}

/** The control that takes focus back when the one that opened a dialog is no longer on screen, such as the Menu button of a narrow screen. */
export const FOCUS_RETURN = 'data-focus-return';

/**
 * A modal dialog on the browser's own <dialog>, so focus is kept inside and Escape closes it. When it closes, focus goes back to the
 * button that opened it, or to the Menu button when that one is behind the menu, so a keyboard user is not sent to the top of the page.
 */
export function Dialog({ title, children, onClose, className }: { title: string; children: ReactNode; onClose: () => void; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    const focused = document.activeElement;
    const opener = focused && focused !== document.body ? focused : lastButton;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      // After the dialog is gone, so the page is as the person left it.
      queueMicrotask(() => {
        const back = usable(opener) ? opener : document.querySelector(`[${FOCUS_RETURN}]`);
        if (usable(back)) back.focus();
      });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={className ? `dialog ${className}` : 'dialog'}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <h2 id={`${id}-title`}>{title}</h2>
      {children}
    </dialog>
  );
}
