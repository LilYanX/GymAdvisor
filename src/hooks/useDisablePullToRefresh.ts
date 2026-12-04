"use client";

import { useEffect } from "react";

/**
 * Renforce le blocage du pull-to-refresh sur certains navigateurs mobiles
 * (Chrome Android) où `overscroll-behavior` seul ne suffit pas toujours.
 */
export function useDisablePullToRefresh(enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    const root = document.documentElement;
    const previous = root.style.overscrollBehaviorY;
    root.style.overscrollBehaviorY = "none";

    let startY = 0;

    const onTouchStart = (event: TouchEvent) => {
      startY = event.touches[0]?.clientY ?? 0;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const currentY = event.touches[0]?.clientY ?? 0;
      const scrollingElement =
        document.scrollingElement ?? document.documentElement;
      const atTop = scrollingElement.scrollTop <= 0;
      const pullingDown = currentY > startY;
      if (atTop && pullingDown && event.cancelable) {
        event.preventDefault();
      }
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });

    return () => {
      root.style.overscrollBehaviorY = previous;
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
    };
  }, [enabled]);
}
