import {
  LIMITS,
  type BillPatch,
  type Charges,
  type Item,
  type ItemPick,
  type NewBill,
  type ProofReading,
  type ScannedReceipt,
  type SplitOptions,
} from './model';

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export const cleanText = (v: unknown, max: number): string =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : '';

export const cleanMoney = (v: unknown): number => {
  const n = typeof v === 'string' ? Number(v.replace(/\D/g, '')) : Number(v);
  return Number.isFinite(n) ? Math.min(LIMITS.money, Math.max(0, Math.round(n))) : 0;
};

const cleanQty = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(99, Math.max(1, n)) : 1;
};

const cleanId = (v: unknown): string => (typeof v === 'string' && /^[\w-]{1,32}$/.test(v) ? v : '');

export function cleanItems(v: unknown): Item[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const raw of v.slice(0, LIMITS.items)) {
    if (!isObj(raw)) continue;
    const id = cleanId(raw.id);
    const name = cleanText(raw.name, LIMITS.name);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    items.push({ id, name, price: cleanMoney(raw.price), qty: cleanQty(raw.qty) });
  }
  return items;
}

export function cleanCharges(v: unknown): Charges {
  const o = isObj(v) ? v : {};
  return {
    service: cleanMoney(o.service),
    tax: cleanMoney(o.tax),
    discount: cleanMoney(o.discount),
    delivery: cleanMoney(o.delivery),
  };
}

export function cleanOptions(v: unknown): SplitOptions {
  const o = isObj(v) ? v : {};
  const roundTo = o.roundTo === 500 || o.roundTo === 1000 ? o.roundTo : 0;
  const treated = Array.isArray(o.treated)
    ? o.treated.map(cleanId).filter(Boolean).slice(0, LIMITS.members)
    : [];
  return { mode: o.mode === 'rata' ? 'rata' : 'menu', roundTo, treated };
}

export function cleanPicks(v: unknown, items: Item[]): ItemPick[] {
  if (!Array.isArray(v)) return [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const picks = new Map<string, number>();
  for (const raw of v) {
    if (!isObj(raw)) continue;
    const item = byId.get(cleanId(raw.itemId));
    if (!item) continue;
    picks.set(item.id, Math.min(item.qty, cleanQty(raw.qty)));
  }
  return [...picks].map(([itemId, qty]) => ({ itemId, qty }));
}

const cleanNames = (v: unknown): string[] => {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of v) {
    const name = cleanText(raw, LIMITS.name);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names.slice(0, LIMITS.members - 1);
};

const cleanDate = (v: unknown): string | null =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;

export function cleanNewBill(v: unknown): NewBill | string {
  if (!isObj(v)) return 'Data tagihan tidak terbaca.';
  const kind = v.kind === 'iuran' ? 'iuran' : v.kind === 'patungan' ? 'patungan' : null;
  if (!kind) return 'Jenis tagihan tidak dikenal.';
  const payee = isObj(v.payee) ? v.payee : {};
  const bill: NewBill = {
    kind,
    title: cleanText(v.title, LIMITS.title),
    note: cleanText(v.note, LIMITS.note),
    payee: {
      name: cleanText(payee.name, LIMITS.name),
      bank: cleanText(payee.bank, 30),
      number: cleanText(payee.number, 30),
      holder: cleanText(payee.holder, LIMITS.name),
    },
    items: kind === 'patungan' ? cleanItems(v.items) : [],
    charges: kind === 'patungan' ? cleanCharges(v.charges) : cleanCharges(null),
    options: cleanOptions(v.options),
    amount: kind === 'iuran' ? cleanMoney(v.amount) : 0,
    dueDate: cleanDate(v.dueDate),
    members: cleanNames(v.members),
  };
  if (!bill.title) return 'Judul tagihan wajib diisi.';
  if (!bill.payee.name) return 'Nama penerima uang wajib diisi.';
  if (kind === 'iuran' && bill.amount <= 0) return 'Nominal iuran wajib diisi.';
  if (kind === 'iuran' && bill.members.length === 0) return 'Isi minimal satu nama anggota.';
  if (kind === 'patungan' && bill.items.length === 0) return 'Isi minimal satu menu.';
  return bill;
}

export function cleanPatch(v: unknown, items: Item[]): BillPatch {
  if (!isObj(v)) return {};
  const patch: BillPatch = {};
  if ('title' in v) patch.title = cleanText(v.title, LIMITS.title);
  if ('note' in v) patch.note = cleanText(v.note, LIMITS.note);
  if (isObj(v.payee)) {
    patch.payee = {
      name: cleanText(v.payee.name, LIMITS.name),
      bank: cleanText(v.payee.bank, 30),
      number: cleanText(v.payee.number, 30),
      holder: cleanText(v.payee.holder, LIMITS.name),
    };
  }
  if ('items' in v) patch.items = cleanItems(v.items);
  if ('charges' in v) patch.charges = cleanCharges(v.charges);
  if ('options' in v) patch.options = cleanOptions(v.options);
  if ('amount' in v) patch.amount = cleanMoney(v.amount);
  if ('dueDate' in v) patch.dueDate = cleanDate(v.dueDate);
  if ('addMembers' in v) patch.addMembers = cleanNames(v.addMembers);
  if (Array.isArray(v.removeMembers)) patch.removeMembers = v.removeMembers.map(cleanId).filter(Boolean);
  if (Array.isArray(v.picks)) {
    const finalItems = patch.items ?? items;
    patch.picks = v.picks
      .filter(isObj)
      .map((p) => ({ memberId: cleanId(p.memberId), picks: cleanPicks(p.picks, finalItems) }))
      .filter((p) => p.memberId);
  }
  return patch;
}

/** Mengambil objek JSON pertama dari jawaban model, termasuk yang dibungkus ```json. */
export function extractJson(text: unknown): Obj | null {
  if (isObj(text)) return text;
  if (typeof text !== 'string') return null;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(text.slice(start, end + 1));
    return isObj(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

const moneyOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'string' ? Number(v.replace(/[^\d-]/g, '')) : Number(v);
  return Number.isFinite(n) && n !== 0 ? Math.min(LIMITS.money, Math.abs(Math.round(n))) : null;
};

export function cleanScan(raw: unknown): ScannedReceipt | null {
  const o = extractJson(raw);
  if (!o || !Array.isArray(o.items)) return null;
  const items = o.items
    .filter(isObj)
    .map((i) => ({
      name: cleanText(i.name, LIMITS.name),
      qty: cleanQty(i.qty ?? 1),
      lineTotal: moneyOrNull(i.line_total ?? i.lineTotal ?? i.price) ?? 0,
    }))
    .filter((i) => i.name && i.lineTotal > 0)
    .slice(0, LIMITS.items);
  if (items.length === 0) return null;
  return {
    items,
    subtotal: moneyOrNull(o.subtotal),
    service: moneyOrNull(o.service),
    tax: moneyOrNull(o.tax),
    discount: moneyOrNull(o.discount),
    delivery: moneyOrNull(o.delivery),
    rounding: o.rounding === null || o.rounding === undefined ? null : Math.round(Number(o.rounding)) || null,
    total: moneyOrNull(o.total),
  };
}

export function cleanProof(raw: unknown): ProofReading {
  const o = extractJson(raw) ?? {};
  return {
    amount: moneyOrNull(o.amount),
    paidAt: cleanText(o.paid_at ?? o.paidAt, 40) || null,
    bank: cleanText(o.bank, 40) || null,
    reference: cleanText(o.reference, 40) || null,
  };
}
