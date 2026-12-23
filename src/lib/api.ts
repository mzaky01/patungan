import type { Kas, KasAction, NewKas } from '../shared/kas';
import type { Bill, NewBill, ScannedReceipt } from '../shared/model';
import { humanToken } from './turnstile';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

interface Auth {
  key?: string | null;
  token?: string | null;
  human?: 'buat' | 'masuk' | 'baca';
}

async function call<T>(path: string, init: RequestInit & Auth = {}): Promise<T> {
  const { key, token, human, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (human) {
    try {
      const proof = await humanToken(human);
      if (proof) headers.set('x-turnstile', proof);
    } catch (error) {
      throw new ApiError(error instanceof Error ? error.message : 'Verifikasi keamanan gagal.', 0);
    }
  }
  if (key) headers.set('x-kunci', key);
  if (token) headers.set('x-anggota', token);
  if (typeof rest.body === 'string') headers.set('content-type', 'application/json');
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, { ...rest, headers });
  } catch {
    throw new ApiError('Tidak tersambung ke internet. Coba lagi.', 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? 'Terjadi kesalahan. Coba lagi.', res.status);
  return data;
}

const form = (fields: Record<string, Blob | string>) => {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  return body;
};

export const api = {
  create: (bill: NewBill) =>
    call<{ bill: Bill; key: string }>('tagihan', {
      method: 'POST',
      human: 'buat',
      body: JSON.stringify(bill),
    }),
  get: (id: string) => call<Bill>(`tagihan/${id}`),
  update: (id: string, key: string, patch: object) =>
    call<Bill>(`tagihan/${id}`, { method: 'PATCH', key, body: JSON.stringify(patch) }),
  remove: (id: string, key: string) => call<{ ok: true }>(`tagihan/${id}`, { method: 'DELETE', key }),
  setQris: (id: string, key: string, image: Blob | null) =>
    image
      ? call<Bill>(`tagihan/${id}/qris`, { method: 'PUT', key, body: form({ foto: image }) })
      : call<Bill>(`tagihan/${id}/qris`, { method: 'DELETE', key }),
  qrisUrl: (id: string, version: string) => `/api/tagihan/${id}/qris?v=${encodeURIComponent(version)}`,
  join: (id: string, who: { name?: string; memberId?: string }) =>
    call<{ bill: Bill; memberId: string; token: string }>(`tagihan/${id}/anggota`, {
      method: 'POST',
      human: who.memberId ? undefined : 'masuk',
      body: JSON.stringify(who),
    }),
  setPicks: (id: string, memberId: string, token: string, picks: { itemId: string; qty: number }[]) =>
    call<Bill>(`tagihan/${id}/anggota/${memberId}/pilihan`, {
      method: 'PUT',
      token,
      body: JSON.stringify(picks),
    }),
  pay: (id: string, memberId: string, token: string, method: 'transfer' | 'tunai', proof: Blob | null) =>
    call<Bill>(`tagihan/${id}/anggota/${memberId}/bayar`, {
      method: 'POST',
      token,
      body: form(proof ? { cara: method, foto: proof } : { cara: method }),
    }),
  setStatus: (id: string, key: string, memberId: string, status: 'lunas' | 'belum', extra: object = {}) =>
    call<Bill>(`tagihan/${id}/anggota/${memberId}/status`, {
      method: 'POST',
      key,
      body: JSON.stringify({ status, ...extra }),
    }),
  release: (id: string, key: string, memberId: string) =>
    call<Bill>(`tagihan/${id}/anggota/${memberId}/lepas`, { method: 'POST', key }),
  async proofUrl(id: string, key: string, memberId: string): Promise<string> {
    const res = await fetch(`/api/tagihan/${id}/anggota/${memberId}/bukti`, { headers: { 'x-kunci': key } });
    if (!res.ok) throw new ApiError('Foto bukti sudah dihapus atau tidak ada.', res.status);
    return URL.createObjectURL(await res.blob());
  },
  readReceipt: (photo: Blob) =>
    call<ScannedReceipt>('baca-struk', { method: 'POST', human: 'baca', body: form({ foto: photo }) }),
};

export const kasApi = {
  create: (kas: NewKas) =>
    call<{ kas: Kas; key: string }>('kas', { method: 'POST', human: 'buat', body: JSON.stringify(kas) }),
  get: (id: string) => call<Kas>(`kas/${id}`),
  act: (id: string, key: string, action: KasAction) =>
    call<Kas>(`kas/${id}`, { method: 'PATCH', key, body: JSON.stringify(action) }),
  remove: (id: string, key: string) => call<{ ok: true }>(`kas/${id}`, { method: 'DELETE', key }),
  addExpense: (
    id: string,
    key: string,
    expense: { desc: string; date: string; amount: number; photo: Blob | null },
  ) =>
    call<Kas>(`kas/${id}/pengeluaran`, {
      method: 'POST',
      key,
      body: form({
        ket: expense.desc,
        tanggal: expense.date,
        nominal: String(expense.amount),
        ...(expense.photo && { foto: expense.photo }),
      }),
    }),
  photoUrl: (id: string, expenseId: string) => `/api/kas/${id}/foto/${expenseId}`,
  setQris: (id: string, key: string, image: Blob | null) =>
    image
      ? call<Kas>(`kas/${id}/qris`, { method: 'PUT', key, body: form({ foto: image }) })
      : call<Kas>(`kas/${id}/qris`, { method: 'DELETE', key }),
  qrisUrl: (id: string, version: string) => `/api/kas/${id}/qris?v=${encodeURIComponent(version)}`,
};
