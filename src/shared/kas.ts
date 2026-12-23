import { LIMITS, type Payee } from './model';
import { roundPreservingSum } from '../lib/split';
import { cleanText, cleanMoney } from './validate';

export const KAS_LIMITS = {
  payments: 1500,
  expenses: 300,
  photos: 30,
  photoBytes: 500_000,
  monthsBack: 24,
  monthsAhead: 24,
} as const;

export interface KasMember {
  id: string;
  name: string;
  fromMonth: string;
}

export interface KasPayment {
  id: string;
  memberId: string;
  amount: number;
  date: string;
  method: 'transfer' | 'tunai';
}

export interface KasExpense {
  id: string;
  desc: string;
  date: string;
  amount: number;
  hasPhoto: boolean;
}

export interface Kas {
  id: string;
  title: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  payee: Payee;
  amount: number;
  dueDay: number;
  startMonth: string;
  members: KasMember[];
  payments: KasPayment[];
  expenses: KasExpense[];
  closedMonth: string | null;
  settled: string[];
}

export interface NewKas {
  title: string;
  note: string;
  payee: Omit<Payee, 'hasQris'>;
  amount: number;
  dueDay: number;
  startMonth: string;
  members: string[];
}

export type KasAction =
  | { type: 'bayar'; memberId: string; amount: number; date: string; method: 'transfer' | 'tunai' }
  | { type: 'batalBayar'; paymentId: string }
  | { type: 'hapusPengeluaran'; expenseId: string }
  | { type: 'tambahAnggota'; name: string; fromMonth: string }
  | { type: 'hapusAnggota'; memberId: string }
  | { type: 'rekening'; payee: Omit<Payee, 'hasQris'> }
  | { type: 'tutup'; month: string }
  | { type: 'buka' }
  | { type: 'selesai'; memberId: string; done: boolean };

export const todayWib = (now = new Date()): string =>
  new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);

const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;

export const addMonths = (month: string, n: number): string => {
  const i = monthIndex(month) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
};

export const monthRange = (from: string, to: string): string[] =>
  Array.from({ length: Math.max(0, monthIndex(to) - monthIndex(from) + 1) }, (_, i) => addMonths(from, i));

export type CellStatus = 'lunas' | 'muka' | 'telat' | 'belum';

export interface MonthCell {
  month: string;
  covered: number;
  status: CellStatus;
}

export interface MemberSummary {
  member: KasMember;
  cells: MonthCell[];
  paid: number;
  obligation: number;
  arrears: number;
  lateMonths: number;
  prepaidMonths: number;
  expenseShare: number;
  balance: number;
}

export interface KasSummary {
  month: string;
  endMonth: string;
  collected: number;
  spent: number;
  cash: number;
  members: MemberSummary[];
}

export function summarize(kas: Kas, today = todayWib()): KasSummary {
  const month = today.slice(0, 7);
  const day = Number(today.slice(8, 10));
  const endMonth = kas.closedMonth ?? month;
  const lastAhead = addMonths(endMonth, KAS_LIMITS.monthsAhead);

  const members = kas.members.map((member) => {
    const paid = kas.payments.filter((p) => p.memberId === member.id).reduce((s, p) => s + p.amount, 0);
    const due = monthRange(member.fromMonth, endMonth).length;
    const cells: MonthCell[] = [];
    let left = paid;
    // uang selalu mengisi bulan terlama dulu, sisanya jadi bayar di muka
    for (let m = member.fromMonth; m <= lastAhead && (m <= endMonth || left > 0); m = addMonths(m, 1)) {
      const covered = Math.min(kas.amount, left);
      left -= covered;
      const overdue = m < month || (m === month && day > kas.dueDay) || kas.closedMonth !== null;
      const status: CellStatus =
        m > endMonth || (m > month && covered === kas.amount)
          ? 'muka'
          : covered === kas.amount
            ? 'lunas'
            : overdue
              ? 'telat'
              : 'belum';
      cells.push({ month: m, covered, status });
    }
    const late = cells.filter((c) => c.status === 'telat');
    return {
      member,
      cells,
      paid,
      obligation: due * kas.amount,
      arrears: late.reduce((s, c) => s + kas.amount - c.covered, 0),
      lateMonths: late.length,
      prepaidMonths: cells.filter((c) => c.status === 'muka' && c.covered === kas.amount).length,
      expenseShare: 0,
      balance: 0,
    };
  });

  const collected = members.reduce((s, m) => s + m.paid, 0);
  const spent = kas.expenses.reduce((s, e) => s + e.amount, 0);

  // pengeluaran dibagi sebanding bulan ikut; kalau semua ikut sejak awal hasilnya rata
  const totalDue = members.reduce((s, m) => s + m.obligation, 0);
  const exact = members.map((m) =>
    totalDue > 0 ? (spent * m.obligation) / totalDue : spent / members.length,
  );
  const shares = roundPreservingSum(exact, members.length > 0 ? spent : 0);
  members.forEach((m, i) => {
    m.expenseShare = shares[i];
    m.balance = m.paid - shares[i];
  });

  return { month, endMonth, collected, spent, cash: collected - spent, members };
}

export const cleanMonth = (v: unknown, min: string, max: string): string | null =>
  typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= min && v <= max ? v : null;

export const cleanPastDate = (v: unknown, today = todayWib()): string | null =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v &&
  v >= '2020-01-01' &&
  v <= today
    ? v
    : null;

export const cleanKasPayee = (v: unknown): NewKas['payee'] => {
  const o = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};
  return {
    name: cleanText(o.name, LIMITS.name),
    bank: cleanText(o.bank, 30),
    number: cleanText(o.number, 30),
    holder: cleanText(o.holder, LIMITS.name),
  };
};

export function cleanNewKas(v: unknown, today = todayWib()): NewKas | string {
  if (typeof v !== 'object' || v === null) return 'Data kas tidak terbaca.';
  const o = v as Record<string, unknown>;
  const month = today.slice(0, 7);
  const startMonth = cleanMonth(o.startMonth, addMonths(month, -KAS_LIMITS.monthsBack), month);
  const dueDay = Math.round(Number(o.dueDay));
  const names = new Map<string, string>();
  for (const raw of Array.isArray(o.members) ? o.members : []) {
    const name = cleanText(raw, LIMITS.name);
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  const kas = {
    title: cleanText(o.title, LIMITS.title),
    note: cleanText(o.note, LIMITS.note),
    payee: cleanKasPayee(o.payee),
    amount: cleanMoney(o.amount),
    members: [...names.values()].slice(0, LIMITS.members),
  };
  if (!kas.title) return 'Nama kas wajib diisi.';
  if (!kas.payee.name) return 'Nama bendahara wajib diisi.';
  if (kas.amount <= 0) return 'Nominal iuran wajib diisi.';
  if (!startMonth) return 'Bulan mulai tidak valid.';
  if (!(dueDay >= 1 && dueDay <= 28)) return 'Tanggal jatuh tempo harus 1 sampai 28.';
  if (kas.members.length === 0) return 'Isi minimal satu nama anggota.';
  return { ...kas, startMonth, dueDay };
}
