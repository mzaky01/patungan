import type { Bill, NewBill, ScannedReceipt } from '../shared/model';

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
}

async function call<T>(path: string, init: RequestInit & Auth = {}): Promise<T> {
  const { key, token, ...rest } = init;
  const headers = new Headers(rest.headers);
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
    call<{ bill: Bill; key: string }>('tagihan', { method: 'POST', body: JSON.stringify(bill) }),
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
    call<ScannedReceipt>('baca-struk', { method: 'POST', body: form({ foto: photo }) }),
};
