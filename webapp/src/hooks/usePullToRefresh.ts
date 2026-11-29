import { useEffect, useRef, useState } from 'react';

export function usePullToRefresh(onRefresh: () => Promise<unknown> | void, enabled = true) {
  const [pulling, setPulling] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const active = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    const threshold = 72;
    const max = 110;
    const onStart = (e: TouchEvent) => {
      if (refreshing || window.scrollY > 0 || e.touches.length !== 1) return;
      startY.current = e.touches[0].clientY;
      active.current = true;
    };
    const onMove = (e: TouchEvent) => {
      if (!active.current || startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0) { setPulling(0); return; }
      if (window.scrollY > 0) { active.current = false; setPulling(0); return; }
      e.preventDefault();
      setPulling(Math.min(max, dy * 0.45));
    };
    const finish = async () => {
      if (!active.current) return;
      const should = pulling >= threshold;
      active.current = false;
      startY.current = null;
      setPulling(0);
      if (!should) return;
      setRefreshing(true);
      try { await onRefresh(); } finally { setRefreshing(false); }
    };
    const onEnd = () => { void finish(); };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, [enabled, onRefresh, pulling, refreshing]);

  return { pulling, refreshing };
}
