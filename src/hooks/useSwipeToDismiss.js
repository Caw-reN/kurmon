import { useRef, useState } from 'react';

/**
 * Horizontal swipe-to-dismiss touch hook for toasts, banners, and floating cards.
 * Only locks horizontal gesture when horizontal movement clearly exceeds vertical movement.
 */
export function useSwipeToDismiss({ onDismiss, enabled = true, threshold = 80 } = {}) {
  const startRef = useRef(null);
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const onTouchStart = (e) => {
    if (!enabled || !e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    startRef.current = { x: t.clientX, y: t.clientY, locked: null };
  };

  const onTouchMove = (e) => {
    if (!enabled || !startRef.current || !e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - startRef.current.x;
    const dy = t.clientY - startRef.current.y;

    if (startRef.current.locked === null) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        startRef.current.locked = 'x';
        setDragging(true);
      } else if (Math.abs(dy) > 10) {
        startRef.current.locked = 'y';
        return;
      } else {
        return;
      }
    }

    if (startRef.current.locked === 'x') {
      setOffsetX(dx);
    }
  };

  const finishGesture = () => {
    if (!startRef.current) return;
    const finalX = offsetX;
    startRef.current = null;
    setDragging(false);
    if (enabled && Math.abs(finalX) >= threshold) {
      setOffsetX(0);
      onDismiss?.();
    } else {
      setOffsetX(0);
    }
  };

  const swipeStyle = offsetX !== 0 || dragging
    ? {
        transform: `translateX(${offsetX}px)`,
        opacity: Math.max(0.25, 1 - Math.abs(offsetX) / (threshold * 2.2)),
        transition: dragging ? 'none' : 'transform 180ms ease-out, opacity 180ms ease-out',
      }
    : undefined;

  return {
    swipeHandlers: enabled
      ? {
          onTouchStart,
          onTouchMove,
          onTouchEnd: finishGesture,
          onTouchCancel: finishGesture,
        }
      : {},
    swipeStyle,
    isSwiping: dragging,
  };
}
