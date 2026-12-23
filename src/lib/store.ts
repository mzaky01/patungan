import type { Kind, Payee } from '../shared/model';

export interface OwnBill {
  id: string;
  kind: Kind | 'kas';
  title: string;
  key: string;
  createdAt: string;
}

export interface MemberPass {
  memberId: string;
  token: string;
}

const read = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const write = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // penyimpanan penuh atau dimatikan; aplikasi tetap jalan
  }
};

const OWN = 'patungan:riwayat';
const PAYEE = 'patungan:rekening';

export const store = {
  ownBills: () => read<OwnBill[]>(OWN, []),
  ownBill: (id: string) => read<OwnBill[]>(OWN, []).find((b) => b.id === id) ?? null,
  saveOwnBill(bill: OwnBill) {
    write(OWN, [bill, ...read<OwnBill[]>(OWN, []).filter((b) => b.id !== bill.id)].slice(0, 50));
  },
  forgetOwnBill(id: string) {
    write(
      OWN,
      read<OwnBill[]>(OWN, []).filter((b) => b.id !== id),
    );
  },
  memberPass: (billId: string) => read<MemberPass | null>(`patungan:anggota:${billId}`, null),
  saveMemberPass: (billId: string, pass: MemberPass | null) => write(`patungan:anggota:${billId}`, pass),
  lastPayee: () => read<Omit<Payee, 'hasQris'> | null>(PAYEE, null),
  saveLastPayee: (payee: Omit<Payee, 'hasQris'>) => write(PAYEE, payee),
  draft: <T>(name: string) => read<T | null>(`patungan:draf:${name}`, null),
  saveDraft: (name: string, value: unknown) => write(`patungan:draf:${name}`, value),
};
