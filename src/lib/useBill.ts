import { useCallback, useEffect, useState } from 'react';
import type { Bill } from '../shared/model';
import { api, ApiError } from './api';

/** Memuat tagihan dan memuat ulang saat tab dibuka lagi, supaya status bayar terbaru terlihat. */
export function useBill(id: string) {
  const [bill, setBill] = useState<Bill | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setBill(await api.get(id));
      setError('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Tagihan gagal dimuat.');
    }
  }, [id]);

  useEffect(() => {
    void reload();
    const onShow = () => document.visibilityState === 'visible' && void reload();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [reload]);

  return { bill, setBill, error, reload };
}
