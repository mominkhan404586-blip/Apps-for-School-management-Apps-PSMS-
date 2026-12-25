import { useEffect, type RefObject } from 'react';

export interface ContainsLike<T = Node | null> {
  contains: (target: T) => boolean;
}

/**
 * Pure helper: returns true when an event target is outside every provided container.
 * Safe in non-DOM (Node unit test) environments.
 */
export function isTargetOutsideContainers<T>(
  target: T | null | undefined,
  containers: ReadonlyArray<ContainsLike<T> | null | undefined>
): boolean {
  if (!target) return false;
  return containers.every((el) => !el || !el.contains(target));
}

/**
 * Pure helper: returns true when a target is outside the currently open element
 * identified by a matching data attribute selector (ideal for table row `⋮` menus).
 */
export function isDismissKey(key: string): boolean {
  return key === 'Escape';
}

/**
 * Closes a single popover/dropdown/menu when the user clicks/taps outside its refs
 * or presses Escape.
 */
export function useDismissibleLayer(
  isOpen: boolean,
  onDismiss: () => void,
  refs: ReadonlyArray<RefObject<HTMLElement | null>>
): void {
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (!(event.target instanceof Node)) return;
      const elements = refs.map((ref) => ref.current);
      if (isTargetOutsideContainers(event.target, elements)) {
        onDismiss();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isDismissKey(event.key)) {
        onDismiss();
      }
    };

    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('touchstart', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('touchstart', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onDismiss, refs]);
}

/**
 * Closes any active table-row/dynamic menu when clicking/tapping outside the
 * element marked with `data-dismiss-menu={activeId}` or pressing Escape.
 */
export function useDismissibleMenuByAttr(
  activeId: string | null,
  attrName: string,
  onDismiss: () => void
): void {
  useEffect(() => {
    if (!activeId) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;
      const escapedId = activeId.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      const insideActiveMenu = target.closest(`[${attrName}="${escapedId}"]`);
      if (!insideActiveMenu) {
        onDismiss();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isDismissKey(event.key)) {
        onDismiss();
      }
    };

    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('touchstart', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('touchstart', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeId, attrName, onDismiss]);
}
