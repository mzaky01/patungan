export interface Person {
  id: string;
  name: string;
}

export interface Item {
  id: string;
  name: string;
  price: number;
  qty: number;
  /** Kosong berarti dibagi ke semua orang. */
  sharedBy: string[];
}

export interface Charges {
  servicePct: number;
  taxPct: number;
  discount: number;
  delivery: number;
}

export interface ItemShare {
  itemId: string;
  name: string;
  amount: number;
}

export interface PersonShare {
  person: Person;
  items: ItemShare[];
  itemsTotal: number;
  extras: number;
  total: number;
}

export interface SplitResult {
  subtotal: number;
  service: number;
  tax: number;
  discount: number;
  delivery: number;
  total: number;
  shares: PersonShare[];
}

const sharersOf = (item: Item, people: Person[]): string[] => {
  const known = item.sharedBy.filter((id) => people.some((p) => p.id === id));
  return known.length > 0 ? known : people.map((p) => p.id);
};

/**
 * Membulatkan tiap nilai ke rupiah utuh tanpa mengubah jumlah totalnya
 * (metode sisa terbesar).
 */
export function roundPreservingSum(values: number[], target: number): number[] {
  const floors = values.map(Math.floor);
  let rest = target - floors.reduce((a, b) => a + b, 0);
  const order = values
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);

  const result = [...floors];
  for (let k = 0; rest > 0 && order.length > 0; k = (k + 1) % order.length, rest--) {
    result[order[k].i] += 1;
  }
  return result;
}

export function splitBill(people: Person[], items: Item[], charges: Charges): SplitResult {
  const lineTotal = (item: Item) => Math.max(0, item.price) * Math.max(0, item.qty);

  const subtotal = items.reduce((sum, item) => sum + lineTotal(item), 0);
  const service = (subtotal * Math.max(0, charges.servicePct)) / 100;
  const tax = ((subtotal + service) * Math.max(0, charges.taxPct)) / 100;
  const delivery = Math.max(0, charges.delivery);
  const discount = Math.min(Math.max(0, charges.discount), subtotal + service + tax);
  const total = Math.round(subtotal + service + tax - discount + delivery);

  if (people.length === 0) {
    return { subtotal, service, tax, discount, delivery, total, shares: [] };
  }

  const raw = people.map((person) => {
    const shares = items
      .filter((item) => sharersOf(item, people).includes(person.id))
      .map((item) => ({
        itemId: item.id,
        name: item.name,
        amount: lineTotal(item) / sharersOf(item, people).length,
      }));
    const base = shares.reduce((sum, s) => sum + s.amount, 0);
    const weight = subtotal > 0 ? base / subtotal : 0;
    const exact = base + (service + tax - discount) * weight + delivery / people.length;
    return { person, shares, exact };
  });

  const totals = roundPreservingSum(
    raw.map((r) => r.exact),
    total,
  );

  return {
    subtotal,
    service,
    tax,
    discount,
    delivery,
    total,
    shares: raw.map((r, i) => {
      const items = r.shares.map((s) => ({ ...s, amount: Math.round(s.amount) }));
      const itemsTotal = items.reduce((sum, s) => sum + s.amount, 0);
      return { person: r.person, items, itemsTotal, extras: totals[i] - itemsTotal, total: totals[i] };
    }),
  };
}
