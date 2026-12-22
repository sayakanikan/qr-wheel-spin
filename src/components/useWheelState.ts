'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicState } from '@/lib/store';

export function useWheelState(pollIntervalMs = 1500) {
  const [state, setState] = useState<PublicState | null>(null);
  const [serverOffset, setServerOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const applyState = useCallback((next: PublicState) => {
    setState(next);
    setServerOffset(next.serverNow - Date.now());
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) throw new Error('Gagal memuat data.');
      const data = (await res.json()) as PublicState;
      if (mountedRef.current) {
        applyState(data);
        setLoading(false);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Gangguan koneksi.');
        setLoading(false);
      }
    }
  }, [applyState]);

  useEffect(() => {
    mountedRef.current = true;
    const load = async () => {
      await refresh();
    };
    void load();

    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void refresh();
      }
    }, pollIntervalMs);

    const onVisibility = () => {
      if (!document.hidden) {
        void refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [pollIntervalMs, refresh]);

  return { state, applyState, serverOffset, loading, error, refresh };
}
