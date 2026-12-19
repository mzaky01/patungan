import type { Charges, Item, Person } from './split';

export interface BillState {
  title: string;
  people: Person[];
  items: Item[];
  charges: Charges;
  payerId: string | null;
}

const KEY = 'patungan:v1';

export const emptyBill = (): BillState => ({
  title: '',
  people: [],
  items: [],
  charges: { servicePct: 0, taxPct: 0, discount: 0, delivery: 0 },
  payerId: null,
});

export function loadBill(): BillState {
  try {
    const saved = localStorage.getItem(KEY);
    return saved ? { ...emptyBill(), ...(JSON.parse(saved) as Partial<BillState>) } : emptyBill();
  } catch {
    return emptyBill();
  }
}

export function saveBill(state: BillState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // penyimpanan penuh atau dimatikan; aplikasi tetap jalan
  }
}
