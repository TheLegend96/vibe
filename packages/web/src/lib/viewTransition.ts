import type { NavigateFunction, To } from 'react-router';

/**
 * Navigates cleanly without capturing full-document ViewTransition snapshots
 * so persistent top-bar, sidebar, and dock targets stay immediately interactive.
 */
export function viewNavigate(navigate: NavigateFunction, to: To | number): void {
  if (typeof to === 'number') {
    void navigate(to);
  } else {
    void navigate(to);
  }
}
