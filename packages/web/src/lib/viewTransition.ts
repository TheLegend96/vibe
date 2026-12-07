import { flushSync } from 'react-dom';
import type { NavigateFunction, To } from 'react-router';

/**
 * Wraps same-document state or route updates in `document.startViewTransition`
 * when supported and motion is allowed, restoring focus cleanly when needed.
 */
export function runWithViewTransition(update: () => void, afterFinish?: () => void): void {
  const prefersReduced =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const doc = typeof document !== 'undefined' ? (document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  }) : undefined;

  if (!doc?.startViewTransition || prefersReduced) {
    update();
    afterFinish?.();
    return;
  }

  try {
    const transition = doc.startViewTransition(() => {
      flushSync(update);
    });
    void transition.finished.finally(() => {
      afterFinish?.();
    });
  } catch {
    update();
    afterFinish?.();
  }
}

export function viewNavigate(navigate: NavigateFunction, to: To | number): void {
  runWithViewTransition(() => {
    if (typeof to === 'number') {
      void navigate(to);
    } else {
      void navigate(to);
    }
  });
}
