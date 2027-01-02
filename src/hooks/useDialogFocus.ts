import { useEffect, useRef, type RefObject } from 'react';

const dialogStack: symbol[] = [];
let bodyOverflowBeforeLock: string | null = null;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Accessible dialog behavior shared by every modal:
 * - moves focus into the dialog on open
 * - traps Tab / Shift+Tab inside the dialog
 * - closes on Escape
 * - locks background scroll
 * - restores focus to the trigger element on close
 */
export function useDialogFocus(
  onClose: () => void,
  initialFocusSelector?: string,
): RefObject<HTMLDivElement | null> {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialogId = Symbol('dialog');
    if (dialogStack.length === 0) {
      bodyOverflowBeforeLock = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    dialogStack.push(dialogId);
    const dialog = dialogRef.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const getFocusable = (): HTMLElement[] => {
      if (!dialog) return [];
      return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.getClientRects().length > 0 && el.getAttribute('aria-hidden') !== 'true',
      );
    };

    const focusables = getFocusable();
    const preferred = initialFocusSelector
      ? dialog?.querySelector<HTMLElement>(initialFocusSelector)
      : null;
    (preferred ?? focusables[0] ?? dialog)?.focus({ preventScroll: true });

    function handleKeyDown(e: KeyboardEvent) {
      if (dialogStack[dialogStack.length - 1] !== dialogId) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !dialog) return;
      const items = getFocusable();
      if (items.length === 0) {
        e.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const activeIndex = active ? items.indexOf(active) : -1;
      if (e.shiftKey) {
        // Wrap from the first tabbable, or from a non-tabbable focus target
        // inside the dialog such as its tabindex=-1 heading.
        if (activeIndex <= 0) {
          e.preventDefault();
          last.focus();
        }
      } else if (activeIndex === -1 || activeIndex === items.length - 1) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      const stackIndex = dialogStack.indexOf(dialogId);
      if (stackIndex >= 0) dialogStack.splice(stackIndex, 1);
      if (dialogStack.length === 0) {
        document.body.style.overflow = bodyOverflowBeforeLock ?? '';
        bodyOverflowBeforeLock = null;
      }
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, []);

  return dialogRef;
}
