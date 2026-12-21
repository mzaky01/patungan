import type { Bill, Charges, Item, Member, SplitOptions } from '../shared/model';

export interface ShareLine {
  itemId: string;
  name: string;
  qty: number;
  amount: number;
}

export interface Share {
  member: Member;
  lines: ShareLine[];
  /** Harga menu yang menjadi bagian orang ini. */
  base: number;
  /** Bagian tepat dalam rupiah utuh, jumlah semua orang sama dengan total. */
  total: number;
  /** Yang perlu ditransfer setelah pembulatan. Penalang selalu 0. */
  due: number;
  treated: boolean;
}

export interface SplitResult {
  subtotal: number;
  service: number;
  tax: number;
  discount: number;
  delivery: number;
  total: number;
  unassigned: { itemId: string; name: string; qty: number; amount: number }[];
  shares: Share[];
}

type BillLike = Pick<Bill, 'items' | 'charges' | 'options' | 'members'>;

/** Membulatkan ke rupiah utuh tanpa mengubah jumlahnya (metode sisa terbesar). */
export function roundPreservingSum(values: number[], target: number): number[] {
  const floors = values.map((v) => Math.floor(v));
  let rest = target - floors.reduce((a, b) => a + b, 0);
  const order = values
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  const result = [...floors];
  for (let k = 0; rest > 0 && order.length > 0; k = (k + 1) % order.length, rest--) result[order[k].i] += 1;
  for (
    let k = order.length - 1;
    rest < 0 && order.length > 0;
    k = (k - 1 + order.length) % order.length, rest++
  )
    result[order[k].i] -= 1;
  return result;
}

export const lineTotal = (item: Item) => Math.max(0, item.price) * Math.max(1, item.qty);

export const chargesTotal = (subtotal: number, c: Charges) =>
  subtotal + c.service + c.tax - Math.min(c.discount, subtotal + c.service + c.tax) + c.delivery;

function payeeIndex(members: Member[]): number {
  const i = members.findIndex((m) => m.isPayee);
  return i >= 0 ? i : 0;
}

export function splitBill({ items, charges, options, members }: BillLike): SplitResult {
  const subtotal = items.reduce((sum, item) => sum + lineTotal(item), 0);
  const service = Math.max(0, charges.service);
  const tax = Math.max(0, charges.tax);
  const discount = Math.min(Math.max(0, charges.discount), subtotal + service + tax);
  const delivery = Math.max(0, charges.delivery);
  const total = Math.round(subtotal + service + tax - discount + delivery);
  const unassigned: SplitResult['unassigned'] = [];

  if (members.length === 0) {
    return { subtotal, service, tax, discount, delivery, total, unassigned, shares: [] };
  }

  const payee = payeeIndex(members);
  const lines: ShareLine[][] = members.map(() => []);
  const base = members.map(() => 0);
  const exact = members.map(() => 0);

  if (options.mode === 'rata') {
    members.forEach((_, i) => (exact[i] = total / members.length));
    items.forEach((item) => members.forEach((_, i) => (base[i] += lineTotal(item) / members.length)));
  } else {
    for (const item of items) {
      const full = lineTotal(item);
      const takers = members
        .map((m, i) => ({ i, qty: m.picks.find((p) => p.itemId === item.id)?.qty ?? 0 }))
        .filter((t) => t.qty > 0);
      const taken = takers.reduce((sum, t) => sum + t.qty, 0);
      const denom = Math.max(taken, item.qty);
      for (const t of takers) {
        const amount = (full * t.qty) / denom;
        base[t.i] += amount;
        lines[t.i].push({ itemId: item.id, name: item.name, qty: t.qty, amount });
      }
      if (taken < item.qty) {
        const amount = (full * (item.qty - taken)) / denom;
        unassigned.push({ itemId: item.id, name: item.name, qty: item.qty - taken, amount });
        base[payee] += amount;
      }
    }

    const extra = service + tax - discount;
    const orderers = base.map((b, i) => (b > 0 ? i : -1)).filter((i) => i >= 0);
    const deliveryTo = orderers.length > 0 ? orderers : members.map((_, i) => i);
    members.forEach((_, i) => {
      exact[i] = base[i] + (subtotal > 0 ? (extra * base[i]) / subtotal : extra / members.length);
      if (deliveryTo.includes(i)) exact[i] += delivery / deliveryTo.length;
    });
  }

  const treated = new Set(options.treated);
  const payers = members.map((m, i) => (treated.has(m.id) ? -1 : i)).filter((i) => i >= 0);
  if (payers.length > 0 && payers.length < members.length) {
    const gift = members.reduce((sum, m, i) => sum + (treated.has(m.id) ? exact[i] : 0), 0);
    members.forEach((m, i) => {
      exact[i] = treated.has(m.id) ? 0 : exact[i] + gift / payers.length;
    });
  }

  const totals = roundPreservingSum(exact, total);
  const due = totals.map((t, i) => {
    if (i === payee || t <= 0) return 0;
    return options.roundTo > 0 ? Math.ceil(t / options.roundTo) * options.roundTo : t;
  });

  return {
    subtotal,
    service,
    tax,
    discount,
    delivery,
    total,
    unassigned,
    shares: members.map((member, i) => {
      const rounded = lines[i].map((l) => Math.round(l.amount));
      return {
        member,
        lines: lines[i].map((l, k) => ({ ...l, amount: rounded[k] })),
        base: Math.round(base[i]),
        total: totals[i],
        due: due[i],
        treated: treated.has(member.id) && payers.length < members.length && payers.length > 0,
      };
    }),
  };
}

/** Yang perlu dibayar tiap anggota, untuk kedua jenis tagihan. */
export function amountsDue(bill: Bill): Map<string, number> {
  if (bill.kind === 'iuran') return new Map(bill.members.map((m) => [m.id, bill.amount]));
  return new Map(splitBill(bill).shares.map((s) => [s.member.id, s.due]));
}

export interface Progress {
  collected: number;
  expected: number;
  paidCount: number;
  payingCount: number;
  waiting: number;
}

export function progressOf(bill: Bill): Progress {
  const due = amountsDue(bill);
  let collected = 0;
  let expected = 0;
  let paidCount = 0;
  let payingCount = 0;
  let waiting = 0;
  for (const m of bill.members) {
    const amount = due.get(m.id) ?? 0;
    if (m.isPayee || amount <= 0) continue;
    payingCount++;
    expected += amount;
    if (m.status === 'lunas') {
      paidCount++;
      collected += amount;
    } else if (m.status === 'menunggu') waiting++;
  }
  return { collected, expected, paidCount, payingCount, waiting };
}

export const defaultOptions = (): SplitOptions => ({ mode: 'menu', roundTo: 0, treated: [] });
