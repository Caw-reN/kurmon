import { useRef, useState } from 'react';

/**
 * Vertical drag-down-to-close hook for mobile bottom sheets (< 640px).
 * Attach `dragHandlers` to the sheet drag handle / header so inner content scrolling stays unaffected.
 */
export function useBottomSheetDrag({ onClose, threshold = 90 } = {}) {
  const startRef = useRef(null);
  const [offsetY, setOffsetY] = useState(0);
  const [dragging, setDragging] = useState(false);

  const onTouchStart = (e) => {
    if (typeof window !== 'undefined' && window.innerWidth >= 640) return;
    if (!e.touches || e.touches.length !== 1) return;
    startRef.current = {
      y: e.touches[0].clientY,
      time: Date.now(),
    };
    setDragging(true);
  };

  const onTouchMove = (e) => {
    if (!startRef.current || !e.touches || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - startRef.current.y;
    if (dy > 0) {
      setOffsetY(Math.min(dy, 360));
    } else {
      setOffsetY(0);
    }
  };

  const finishDrag = () => {
    if (!startRef.current) return;
    const elapsed = Math.max(1, Date.now() - startRef.current.time);
    const velocity = offsetY / elapsed; // px/ms
    const shouldClose = offsetY >= threshold || (offsetY >= 45 && velocity > 0.45);
    startRef.current = null;
    setDragging(false);
    setOffsetY(0);
    if (shouldClose) {
      onClose?.();
    }
  };

  const sheetStyle = offsetY > 0 || dragging
    ? {
        transform: `translateY(${offsetY}px)`,
        transition: dragging ? 'none' : 'transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1)',
      }
    : undefined;

  return {
    dragHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd: finishDrag,
      onTouchCancel: finishDrag,
    },
    sheetStyle,
    isDragging: dragging,
  };
}
